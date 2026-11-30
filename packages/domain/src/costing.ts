import { roundHalfUp } from './money';

export interface CostRates {
  wagePool: number;
  operationalPool: number;
  wageRate: number;
  operationalRate: number;
}

export function ovenMinutesPerPiece(cycleMinutes: number, capacityUnits: number, piecesPerUnit: number): number {
  const denominator = capacityUnits * piecesPerUnit;
  if (denominator <= 0) {
    return 0;
  }
  return cycleMinutes / denominator;
}

export function computeRates(input: {
  entries: { category: string; amountHalers: number }[];
  laborMinutes: number;
  ovenMinutes: number;
}): CostRates | null {
  if (input.entries.length === 0 || input.laborMinutes <= 0 || input.ovenMinutes <= 0) {
    return null;
  }

  let wagePool = 0;
  let operationalPool = 0;
  for (const entry of input.entries) {
    if (entry.category === 'WAGES' || entry.category === 'OWNER_WAGE') {
      wagePool += entry.amountHalers;
    } else if (
      entry.category === 'ENERGY' ||
      entry.category === 'LEASING' ||
      entry.category === 'RENT' ||
      entry.category === 'OTHER'
    ) {
      operationalPool += entry.amountHalers;
    }
  }

  return {
    wagePool,
    operationalPool,
    wageRate: wagePool / input.laborMinutes,
    operationalRate: operationalPool / input.ovenMinutes,
  };
}

export function productCost(input: {
  materialHalers: number;
  laborSecondsTotal: number;
  ovenMinutesPerPiece: number;
  unsoldRate: number;
  rates: CostRates;
}): { material: number; labor: number; operational: number; unsoldRate: number; total: number } {
  const material = input.materialHalers;
  const labor = (input.laborSecondsTotal / 60) * input.rates.wageRate;
  const operational = input.ovenMinutesPerPiece * input.rates.operationalRate;
  const total = (material + labor + operational) / (1 - input.unsoldRate);
  return { material, labor, operational, unsoldRate: input.unsoldRate, total };
}

export function marginPermille(priceHalers: number, vatPermille: number, costHalers: number): number {
  const priceExcl = priceHalers / (1 + vatPermille / 1000);
  if (priceExcl <= 0) {
    return -1000;
  }
  return roundHalfUp(((priceExcl - costHalers) / priceExcl) * 1000);
}

export function roundRetailPrice(value: number): number {
  if (value < 2000) {
    let k = Math.floor((value - 90) / 100);
    if (k < 0) {
      k = 0;
    }
    while (k * 100 + 90 < value) {
      k += 1;
    }
    return k * 100 + 90;
  }
  return Math.ceil(value / 100) * 100;
}

export function recommendedPrice(costHalers: number, targetMarginPermille: number, vatPermille: number): number {
  const margin = Math.min(Math.max(targetMarginPermille, 0), 999) / 1000;
  const withoutMargin = costHalers / (1 - margin);
  return roundRetailPrice(withoutMargin * (1 + vatPermille / 1000));
}
