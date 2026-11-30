import { describe, expect, it } from 'vitest';
import { availabilityForDay, assignLines, AvailabilityInput, slotAvailability } from './availability';
import { kosileContext } from './kosile.fixture';
import type { DemandLine, PlanItem } from './planning';
import { planFits } from './planning';

function input(overrides?: Partial<AvailabilityInput>): AvailabilityInput {
  return {
    ctx: kosileContext,
    date: '2026-12-01',
    prev: { date: '2026-11-30', lines: [] },
    day: { date: '2026-12-01', lines: [] },
    next: { date: '2026-12-02', lines: [] },
    closedItems: {},
    closedCycles: new Set(),
    currentReserved: {},
    walkinReleased: false,
    ...overrides,
  };
}

function dayOf(overrides?: Partial<AvailabilityInput>): AvailabilityInput {
  return input({
    day: {
      date: '2026-12-01',
      lines: [
        { productId: 'ROHLIK', waveId: 'RANNI', reserved: 0, walkin: 175, frozen: false },
        { productId: 'ROHLIK', waveId: 'DOPOLEDNI', reserved: 0, walkin: 75, frozen: false },
        { productId: 'ROHLIK', waveId: 'POLEDNI', reserved: 0, walkin: 100, frozen: false },
      ],
    },
    ...overrides,
  });
}

function planItemsWithRohlik(quantity: number): PlanItem[] {
  return [
    { productId: 'ROHLIK', waveId: 'RANNI', reserved: quantity, walkin: 175, safety: 9, fillup: 0, planned: 184 + quantity, frozen: false },
    { productId: 'ROHLIK', waveId: 'DOPOLEDNI', reserved: 0, walkin: 75, safety: 4, fillup: 0, planned: 79, frozen: false },
    { productId: 'ROHLIK', waveId: 'POLEDNI', reserved: 0, walkin: 100, safety: 5, fillup: 0, planned: 105, frozen: false },
  ];
}

describe('availabilityForDay', () => {
  it('finds the largest additional quantity that still fits, matching planFits', () => {
    let expected = 0;
    for (let quantity = 0; quantity <= 2000; quantity += 1) {
      if (planFits(kosileContext, '2026-12-01', planItemsWithRohlik(quantity), 0)) {
        expected = quantity;
      } else {
        break;
      }
    }
    const result = availabilityForDay(dayOf());
    expect(result.free.ROHLIK.RANNI).toBe(expected);
    expect(expected).toBeGreaterThan(0);
  });

  it('uses the closed formula for a closed product-day', () => {
    const closedLine: DemandLine = {
      productId: 'ROHLIK',
      waveId: 'RANNI',
      reserved: 30,
      walkin: 60,
      frozen: true,
      frozenPlanned: 100,
    };
    const closedInput = input({
      day: { date: '2026-12-01', lines: [closedLine] },
      closedItems: { ROHLIK: { RANNI: { planned: 100, walkin: 60 } } },
      currentReserved: { ROHLIK: { RANNI: 30 } },
    });
    expect(availabilityForDay(closedInput).free.ROHLIK.RANNI).toBe(10);
    expect(
      availabilityForDay({ ...closedInput, walkinReleased: true }).free.ROHLIK.RANNI,
    ).toBe(70);
  });

  it('reports a prep product as unavailable on a Monday', () => {
    const result = availabilityForDay(
      input({ date: '2026-12-07', day: { date: '2026-12-07', lines: [] } }),
    );
    expect(result.reasons.CROISSANT).toBe('PREP_NOT_POSSIBLE');
    expect(result.free.CROISSANT.RANNI).toBe(0);
  });

  it('returns zero free for a closed product without a stored plan row', () => {
    const closedInput = input({ closedCycles: new Set(['2026-12-01']) });
    const result = availabilityForDay(closedInput);
    expect(result.free.ROHLIK.RANNI).toBe(0);
    expect(result.free.ROHLIK.DOPOLEDNI).toBe(0);
    expect(result.free.ROHLIK.POLEDNI).toBe(0);
  });

  it('uses the previous delivery date for a closed prep product without a stored plan row', () => {
    const closedInput = input({
      date: '2026-12-02',
      day: { date: '2026-12-02', lines: [] },
      closedCycles: new Set(['2026-12-01']),
    });
    expect(availabilityForDay(closedInput).free.CROISSANT.RANNI).toBe(0);
  });

  it('does not add closed stock to production capacity', () => {
    const mixed = input({
      ctx: {
        ...kosileContext,
        products: kosileContext.products.map((product) =>
          product.id === 'ROHLIK' ? { ...product, waveIds: ['POLEDNI'] } : product,
        ),
      },
      date: '2026-12-02',
      day: {
        date: '2026-12-02',
        lines: [
          { productId: 'CROISSANT', waveId: 'RANNI', reserved: 0, walkin: 0, frozen: true, frozenPlanned: 800 },
        ],
      },
      closedItems: { CROISSANT: { RANNI: { planned: 800, walkin: 0 } } },
      closedCycles: new Set(['2026-12-01']),
    });
    const baseline = availabilityForDay(mixed).free.ROHLIK.POLEDNI;
    expect(baseline).toBeGreaterThan(0);
    const result = assignLines(
      mixed,
      [
        { productId: 'CROISSANT', quantity: 800 },
        { productId: 'ROHLIK', quantity: baseline },
      ],
      780,
    );
    expect(result.failed).toEqual([]);
    expect(result.assigned.map((line) => line.productId)).toEqual(['CROISSANT', 'ROHLIK']);
  });

  it('keeps non-prep availability when the previous day labor is over budget', () => {
    const withPrep = dayOf();
    const result = availabilityForDay({
      ...withPrep,
      day: {
        date: '2026-12-01',
        lines: [
          ...withPrep.day.lines,
          { productId: 'CROISSANT', waveId: 'RANNI', reserved: 0, walkin: 10, frozen: false },
        ],
      },
      prev: {
        date: '2026-11-30',
        lines: [{ productId: 'ROHLIK', waveId: 'RANNI', reserved: 6000, walkin: 0, frozen: false }],
      },
    });
    expect(result.free.ROHLIK.RANNI).toBeGreaterThan(0);
  });

  it('returns zero free for a product that is not produced, even with closed items', () => {
    const closedInput = input({
      date: '2026-12-06',
      day: {
        date: '2026-12-06',
        lines: [{ productId: 'ROHLIK', waveId: 'RANNI', reserved: 30, walkin: 60, frozen: true, frozenPlanned: 100 }],
      },
      closedItems: { ROHLIK: { RANNI: { planned: 100, walkin: 60 } } },
      currentReserved: { ROHLIK: { RANNI: 30 } },
    });
    const result = availabilityForDay(closedInput);
    expect(result.reasons.ROHLIK).toBe('DAY_CLOSED');
    expect(result.free.ROHLIK.RANNI).toBe(0);
  });
});

describe('assignLines', () => {
  it('chooses the latest wave that is ready before the slot', () => {
    const result = assignLines(input(), [{ productId: 'ROHLIK', quantity: 1 }], 780);
    expect(result.failed).toEqual([]);
    expect(result.assigned).toEqual([{ productId: 'ROHLIK', waveId: 'POLEDNI', quantity: 1 }]);
  });

  it('falls back to the earlier wave when the latest is full', () => {
    const fullPoledni = input({
      day: {
        date: '2026-12-01',
        lines: [{ productId: 'ROHLIK', waveId: 'POLEDNI', reserved: 1760, walkin: 0, frozen: false }],
      },
    });
    const result = assignLines(fullPoledni, [{ productId: 'ROHLIK', quantity: 1 }], 780);
    expect(result.failed).toEqual([]);
    expect(result.assigned).toEqual([{ productId: 'ROHLIK', waveId: 'DOPOLEDNI', quantity: 1 }]);
  });

  it('fails the second line when the first consumes the free capacity', () => {
    const alone = assignLines(input(), [{ productId: 'HOUSKA', quantity: 1 }], 405);
    expect(alone.failed).toEqual([]);

    const result = assignLines(
      input(),
      [
        { productId: 'ROHLIK', quantity: 1400 },
        { productId: 'HOUSKA', quantity: 1 },
      ],
      405,
    );
    expect(result.assigned).toEqual([{ productId: 'ROHLIK', waveId: 'RANNI', quantity: 1400 }]);
    expect(result.failed).toEqual([{ productId: 'HOUSKA', requested: 1, maxAvailable: 0 }]);
  });
});

describe('slotAvailability', () => {
  it('respects the same-day lead and the online line limit', () => {
    const base = dayOf();
    const availability = availabilityForDay(base);
    const slot = { id: 'S1', startMinute: 660, endMinute: 780, sortOrder: 2 };
    const product = kosileContext.products.find((item) => item.id === 'ROHLIK')!;
    expect(slotAvailability(base, product, slot, availability.free, 'ONLINE', { date: '2026-12-01', minute: 601 })).toBe(0);
    expect(
      slotAvailability(base, product, slot, availability.free, 'PHONE', { date: '2026-12-01', minute: 630 }),
    ).toBeGreaterThan(0);
    expect(
      slotAvailability(base, product, slot, availability.free, 'ONLINE', { date: '2026-12-01', minute: 500 }),
    ).toBe(30);
  });

  it('returns zero beyond the horizon', () => {
    const base = input({ date: '2026-12-16', day: { date: '2026-12-16', lines: [] } });
    const availability = availabilityForDay(base);
    const slot = { id: 'S1', startMinute: 660, endMinute: 780, sortOrder: 2 };
    const product = kosileContext.products.find((item) => item.id === 'ROHLIK')!;
    expect(
      slotAvailability(base, product, slot, availability.free, 'PHONE', { date: '2026-12-01', minute: 500 }),
    ).toBe(0);
  });
});
