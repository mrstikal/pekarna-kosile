import { describe, expect, it } from 'vitest';
import { kosileContext } from './kosile.fixture';
import { buildDayPlan, DemandLine, PlanItem } from './planning';
import type { PlanContext, ProductPlanDef } from './types';

function itemOf(items: PlanItem[], productId: string, waveId: string): PlanItem {
  const item = items.find((candidate) => candidate.productId === productId && candidate.waveId === waveId);
  expect(item).toBeDefined();
  return item!;
}

function kaiserka(): ProductPlanDef {
  const base = kosileContext.products.find((product) => product.id === 'HOUSKA')!;
  return {
    ...base,
    id: 'KAISERKA',
    code: 'KAISERKA',
    name: 'Kaiserka',
    piecesPerUnit: 24,
    isBasic: false,
    fillUpAllowed: false,
    sortOrder: 130,
  };
}

describe('buildDayPlan', () => {
  it('plans reserved plus walk-in plus safety when the plan fits', () => {
    const demand: DemandLine[] = [
      { productId: 'ROHLIK', waveId: 'RANNI', reserved: 50, walkin: 100, frozen: false },
      { productId: 'HOUSKA', waveId: 'RANNI', reserved: 20, walkin: 0, frozen: false },
      { productId: 'KOLAC_TVAROHOVY', waveId: 'DOPOLEDNI', reserved: 10, walkin: 20, frozen: false },
    ];
    const plan = buildDayPlan(kosileContext, '2026-12-01', demand, {
      capWalkin: true,
      applyFillUp: false,
      extraLaborMinutes: 0,
    });
    const rohlik = itemOf(plan.items, 'ROHLIK', 'RANNI');
    expect(rohlik.safety).toBe(5);
    expect(rohlik.planned).toBe(155);
    expect(itemOf(plan.items, 'HOUSKA', 'RANNI').planned).toBe(20);
    expect(itemOf(plan.items, 'KOLAC_TVAROHOVY', 'DOPOLEDNI').planned).toBe(30);
    expect(plan.warnings).toEqual([]);
    expect(plan.loadsByWave.RANNI.length).toBeGreaterThan(0);
  });

  it('removes safety first and non-basic walk-in before basic walk-in', () => {
    const ctx: PlanContext = { ...kosileContext, products: [...kosileContext.products, kaiserka()] };
    const demand: DemandLine[] = [
      { productId: 'HOUSKA', waveId: 'RANNI', reserved: 400, walkin: 200, frozen: false },
      { productId: 'KAISERKA', waveId: 'RANNI', reserved: 0, walkin: 1000, frozen: false },
    ];
    const plan = buildDayPlan(ctx, '2026-12-01', demand, {
      capWalkin: true,
      applyFillUp: false,
      extraLaborMinutes: 0,
    });

    const houska = itemOf(plan.items, 'HOUSKA', 'RANNI');
    expect(houska.reserved).toBe(400);
    expect(houska.walkin).toBe(200);
    expect(houska.safety).toBe(0);
    expect(houska.planned).toBe(600);

    const kaiser = itemOf(plan.items, 'KAISERKA', 'RANNI');
    expect(kaiser.walkin).toBe(960);
    expect(kaiser.planned).toBe(960);

    const capped = plan.warnings.filter((warning) => warning.code === 'WALKIN_CAPPED');
    expect(capped).toHaveLength(2);
    expect(capped.find((warning) => warning.productId === 'HOUSKA')?.message).toContain('10 ks');
    expect(capped.find((warning) => warning.productId === 'KAISERKA')?.message).toContain('40 ks');
  });

  it('reports over capacity when reservations alone exceed it', () => {
    const demand: DemandLine[] = [
      { productId: 'ROHLIK', waveId: 'RANNI', reserved: 1600, walkin: 0, frozen: false },
    ];
    const plan = buildDayPlan(kosileContext, '2026-12-01', demand, {
      capWalkin: true,
      applyFillUp: false,
      extraLaborMinutes: 0,
    });
    expect(itemOf(plan.items, 'ROHLIK', 'RANNI').planned).toBe(1600);
    expect(plan.warnings.some((warning) => warning.code === 'OVER_CAPACITY')).toBe(true);
    expect(plan.warnings.some((warning) => warning.code === 'WALKIN_CAPPED')).toBe(false);
  });

  it('fills free units of the last load of a program', () => {
    const ctx: PlanContext = { ...kosileContext, settings: { ...kosileContext.settings, walkinSafetyPermille: 0 } };
    const demand: DemandLine[] = [{ productId: 'ROHLIK', waveId: 'RANNI', reserved: 0, walkin: 300, frozen: false }];
    const plan = buildDayPlan(ctx, '2026-12-01', demand, {
      capWalkin: true,
      applyFillUp: true,
      extraLaborMinutes: 0,
    });
    const rohlik = itemOf(plan.items, 'ROHLIK', 'RANNI');
    expect(rohlik.fillup).toBe(44);
    expect(rohlik.planned).toBe(344);
  });

  it('keeps frozen lines exactly', () => {
    const demand: DemandLine[] = [
      { productId: 'ROHLIK', waveId: 'RANNI', reserved: 100, walkin: 23, frozen: true, frozenPlanned: 123 },
    ];
    const plan = buildDayPlan(kosileContext, '2026-12-01', demand, {
      capWalkin: true,
      applyFillUp: true,
      extraLaborMinutes: 0,
    });
    const rohlik = itemOf(plan.items, 'ROHLIK', 'RANNI');
    expect(rohlik.frozen).toBe(true);
    expect(rohlik.planned).toBe(123);
    expect(rohlik.fillup).toBe(0);
  });
});
