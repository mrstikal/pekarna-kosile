import { describe, expect, it } from 'vitest';
import { kosileContext } from './kosile.fixture';
import type { PlanContext, ProductPlanDef, SlotDef } from './types';
import { canCustomerCancel, checkReservationRequest, Channel } from './rules';

const slot: SlotDef = { id: 'S1', startMinute: 660, endMinute: 780, sortOrder: 2 };

function withProduct(partial: Partial<ProductPlanDef>): PlanContext {
  const base = kosileContext.products.find((product) => product.id === 'ROHLIK')!;
  return { ...kosileContext, products: [...kosileContext.products, { ...base, ...partial }] };
}

function check(overrides: Partial<Parameters<typeof checkReservationRequest>[0]> = {}) {
  return checkReservationRequest({
    ctx: kosileContext,
    channel: 'ONLINE',
    now: { date: '2026-12-01', minute: 600 },
    date: '2026-12-02',
    slot,
    lines: [{ productId: 'ROHLIK', quantity: 1 }],
    customer: { linked: true, noShowCount: 0 },
    ...overrides,
  });
}

function codes(overrides: Partial<Parameters<typeof checkReservationRequest>[0]> = {}): string[] {
  return check(overrides).violations.map((violation) => violation.code);
}

describe('checkReservationRequest', () => {
  it('accepts a valid online request', () => {
    expect(check().violations).toEqual([]);
  });

  it('reports EMPTY for no lines or a zero quantity', () => {
    expect(codes({ lines: [] })).toContain('EMPTY');
    expect(codes({ lines: [{ productId: 'ROHLIK', quantity: 0 }] })).toContain('EMPTY');
  });

  it('reports DUPLICATE_PRODUCT', () => {
    expect(
      codes({
        lines: [
          { productId: 'ROHLIK', quantity: 1 },
          { productId: 'ROHLIK', quantity: 2 },
        ],
      }),
    ).toContain('DUPLICATE_PRODUCT');
  });

  it('reports DATE_IN_PAST', () => {
    expect(codes({ date: '2026-11-30' })).toContain('DATE_IN_PAST');
  });

  it('reports BEYOND_HORIZON for a regular product but not for a seasonal one', () => {
    expect(codes({ date: '2026-12-16' })).toContain('BEYOND_HORIZON');

    const seasonal = withProduct({ id: 'VANOCKA', code: 'VANOCKA', name: 'Vánočka', category: 'SEASONAL', sortOrder: 270 });
    const result = codes({
      ctx: seasonal,
      date: '2026-12-26',
      lines: [{ productId: 'VANOCKA', quantity: 1 }],
    });
    expect(result).not.toContain('BEYOND_HORIZON');
  });

  it('reports DAY_CLOSED', () => {
    expect(codes({ date: '2026-12-06' })).toContain('DAY_CLOSED');
  });

  it('reports SLOT_TOO_SOON for online at 10:01 for an 11:00 slot', () => {
    expect(
      codes({ now: { date: '2026-12-01', minute: 601 }, date: '2026-12-01' }),
    ).toContain('SLOT_TOO_SOON');
  });

  it('allows a phone request at 10:30 for an 11:00 slot', () => {
    const result = codes({
      channel: 'PHONE' as Channel,
      now: { date: '2026-12-01', minute: 630 },
      date: '2026-12-01',
    });
    expect(result).not.toContain('SLOT_TOO_SOON');
    expect(result).not.toContain('SLOT_PASSED');
  });

  it('reports SLOT_PASSED for a phone request after the slot', () => {
    expect(
      codes({ channel: 'PHONE' as Channel, now: { date: '2026-12-01', minute: 780 }, date: '2026-12-01' }),
    ).toContain('SLOT_PASSED');
  });

  it('reports STANDING_TOO_SOON for today', () => {
    expect(codes({ channel: 'STANDING' as Channel, date: '2026-12-01' })).toContain('STANDING_TOO_SOON');
  });

  it('reports PRODUCT_INACTIVE', () => {
    const ctx = withProduct({ id: 'NEACTIVNI', code: 'NEACTIVNI', name: 'Neaktivní', isActive: false });
    expect(codes({ ctx, lines: [{ productId: 'NEACTIVNI', quantity: 1 }] })).toContain('PRODUCT_INACTIVE');
  });

  it('reports OUT_OF_SEASON', () => {
    const ctx = withProduct({
      id: 'SEZONNI',
      code: 'SEZONNI',
      name: 'Sezónní',
      seasonFrom: '03-01',
      seasonTo: '04-30',
    });
    expect(codes({ ctx, lines: [{ productId: 'SEZONNI', quantity: 1 }] })).toContain('OUT_OF_SEASON');
  });

  it('reports PREP_NOT_POSSIBLE for a Monday', () => {
    expect(codes({ date: '2026-12-07', lines: [{ productId: 'CROISSANT', quantity: 1 }] })).toContain(
      'PREP_NOT_POSSIBLE',
    );
  });

  it('reports PRODUCT_NOT_ONLINE', () => {
    const ctx = withProduct({ id: 'OFFLINE', code: 'OFFLINE', name: 'Jen telefonicky', onlineReservable: false });
    expect(codes({ ctx, lines: [{ productId: 'OFFLINE', quantity: 1 }] })).toContain('PRODUCT_NOT_ONLINE');
  });

  it('reports LINE_LIMIT', () => {
    expect(codes({ lines: [{ productId: 'ROHLIK', quantity: 31 }] })).toContain('LINE_LIMIT');
  });

  it('reports TOTAL_LIMIT', () => {
    const result = codes({
      lines: [
        { productId: 'ROHLIK', quantity: 30 },
        { productId: 'HOUSKA', quantity: 30 },
        { productId: 'KOLAC_TVAROHOVY', quantity: 1 },
      ],
    });
    expect(result).toContain('TOTAL_LIMIT');
    expect(result).not.toContain('LINE_LIMIT');
  });

  it('reports NOT_LINKED and CUSTOMER_BLOCKED', () => {
    expect(codes({ customer: { linked: false, noShowCount: 0 } })).toContain('NOT_LINKED');
    expect(codes({ customer: { linked: true, noShowCount: 3 } })).toContain('CUSTOMER_BLOCKED');
  });

  it('adds the CUSTOMER_HAS_NO_SHOWS warning for phone requests', () => {
    const result = check({ channel: 'PHONE' as Channel, customer: { linked: true, noShowCount: 1 } });
    expect(result.violations).toEqual([]);
    expect(result.warnings).toContain('CUSTOMER_HAS_NO_SHOWS');
  });
});

describe('canCustomerCancel', () => {
  it('allows cancelling an own confirmed reservation with open product-days', () => {
    expect(canCustomerCancel({ status: 'CONFIRMED', isOwnCustomer: true, lineProductDays: [{ closed: false }] })).toBe(
      true,
    );
  });

  it('rejects a closed product-day or the READY status', () => {
    expect(
      canCustomerCancel({ status: 'CONFIRMED', isOwnCustomer: true, lineProductDays: [{ closed: true }] }),
    ).toBe(false);
    expect(canCustomerCancel({ status: 'READY', isOwnCustomer: true, lineProductDays: [{ closed: false }] })).toBe(
      false,
    );
  });
});
