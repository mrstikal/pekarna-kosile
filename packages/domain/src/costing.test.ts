import { describe, expect, it } from 'vitest';
import {
  computeRates,
  marginPermille,
  ovenMinutesPerPiece,
  productCost,
  recommendedPrice,
  roundRetailPrice,
} from './costing';

const overheadEntries = [
  { category: 'WAGES', amountHalers: 15800000 },
  { category: 'OWNER_WAGE', amountHalers: 6000000 },
  { category: 'ENERGY', amountHalers: 7500000 },
  { category: 'LEASING', amountHalers: 8500000 },
  { category: 'RENT', amountHalers: 4500000 },
  { category: 'OTHER', amountHalers: 3000000 },
];

describe('computeRates', () => {
  it('computes the pools and rates from the seed overheads', () => {
    const rates = computeRates({ entries: overheadEntries, laborMinutes: 20000, ovenMinutes: 7000 });
    expect(rates).not.toBeNull();
    expect(rates!.wagePool).toBe(21800000);
    expect(rates!.operationalPool).toBe(23500000);
    expect(rates!.wageRate).toBe(1090);
    expect(rates!.operationalRate).toBeCloseTo(3357.142857, 5);
  });

  it('returns null for empty entries or a zero denominator', () => {
    expect(computeRates({ entries: [], laborMinutes: 20000, ovenMinutes: 7000 })).toBeNull();
    expect(computeRates({ entries: overheadEntries, laborMinutes: 0, ovenMinutes: 7000 })).toBeNull();
  });
});

describe('ovenMinutesPerPiece', () => {
  it('divides the cycle time by the load capacity in pieces', () => {
    expect(ovenMinutesPerPiece(25, 16, 22)).toBeCloseTo(25 / 352, 10);
    expect(ovenMinutesPerPiece(25, 16, 0)).toBe(0);
  });
});

describe('productCost', () => {
  it('adds material, labor and operational cost and adjusts for unsold pieces', () => {
    const cost = productCost({
      materialHalers: 100,
      laborSecondsTotal: 60,
      ovenMinutesPerPiece: 0.1,
      unsoldRate: 0.1,
      rates: { wagePool: 0, operationalPool: 0, wageRate: 1000, operationalRate: 2000 },
    });
    expect(cost.material).toBe(100);
    expect(cost.labor).toBe(1000);
    expect(cost.operational).toBeCloseTo(200, 10);
    expect(cost.total).toBeCloseTo(1444.444444, 5);
  });
});

describe('roundRetailPrice', () => {
  it('rounds to the Czech retail price endings', () => {
    expect(roundRetailPrice(537)).toBe(590);
    expect(roundRetailPrice(590)).toBe(590);
    expect(roundRetailPrice(1995)).toBe(2090);
    expect(roundRetailPrice(2000)).toBe(2000);
    expect(roundRetailPrice(2001)).toBe(2100);
    expect(roundRetailPrice(15731)).toBe(15800);
  });
});

describe('marginPermille', () => {
  it('computes the margin from the price without VAT', () => {
    expect(marginPermille(590, 120, 380)).toBe(279);
  });

  it('returns a finite margin for a zero price', () => {
    expect(marginPermille(0, 120, 380)).toBe(-1000);
  });
});

describe('recommendedPrice', () => {
  it('recommends a price that reaches the target margin', () => {
    expect(recommendedPrice(380, 200, 120)).toBe(590);
  });

  it('stays finite for the highest accepted target margin', () => {
    const price = recommendedPrice(380, 999, 120);
    expect(Number.isFinite(price)).toBe(true);
    expect(price).toBeGreaterThan(0);
  });
});
