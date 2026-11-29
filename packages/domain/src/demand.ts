import { roundHalfUp } from './money';
import { LocalDate, weekday } from './time';
import type { ProductPlanDef, WaveDef } from './types';

export interface Observation {
  date: LocalDate;
  productId: string;
  planned: number;
  pickedUp: number;
  leftover: number;
  soldOutMinute: number | null;
}

export function walkinSold(observation: Observation): number {
  return Math.max(0, observation.planned - observation.pickedUp - observation.leftover);
}

export function adjustedWalkin(observation: Observation, openingMinute: number, closingMinute: number): number {
  const sold = walkinSold(observation);
  if (observation.soldOutMinute !== null && observation.soldOutMinute < closingMinute) {
    const factor = Math.min(
      1.3,
      (closingMinute - openingMinute) / Math.max(1, observation.soldOutMinute - openingMinute),
    );
    return sold * factor;
  }
  return sold;
}

export function splitLargestRemainder(
  total: number,
  weights: { key: string; weight: number; order: number }[],
): Record<string, number> {
  const result: Record<string, number> = {};
  const sum = weights.reduce((acc, item) => acc + item.weight, 0);
  if (sum <= 0) {
    for (const item of weights) {
      result[item.key] = 0;
    }
    return result;
  }

  const exact = weights.map((item) => ({ ...item, value: (total * item.weight) / sum }));
  let assigned = 0;
  for (const item of exact) {
    result[item.key] = Math.floor(item.value);
    assigned += result[item.key];
  }

  let remainder = total - assigned;
  const byRemainder = [...exact].sort((a, b) => {
    const diff = b.value - Math.floor(b.value) - (a.value - Math.floor(a.value));
    return diff !== 0 ? diff : a.order - b.order;
  });
  for (const item of byRemainder) {
    if (remainder <= 0) {
      break;
    }
    result[item.key] += 1;
    remainder -= 1;
  }
  return result;
}

export function forecastWalkin(input: {
  date: LocalDate;
  product: ProductPlanDef;
  waves: WaveDef[];
  observations: Observation[];
  defaults: { weekday: number; waveId: string; quantity: number }[];
  openingMinute: number;
  closingMinute: number;
}): Record<string, number> {
  const day = weekday(input.date);
  const recent = input.observations
    .filter(
      (observation) =>
        observation.productId === input.product.id &&
        observation.date < input.date &&
        weekday(observation.date) === day,
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  let total: number;
  if (recent.length >= 4) {
    const mean =
      recent.reduce((acc, observation) => acc + adjustedWalkin(observation, input.openingMinute, input.closingMinute), 0) /
      recent.length;
    total = roundHalfUp(mean);
  } else {
    total = input.defaults
      .filter((item) => item.weekday === day)
      .reduce((acc, item) => acc + item.quantity, 0);
  }

  const waves = input.waves.filter((wave) => input.product.waveIds.includes(wave.id));
  const weights = waves.map((wave) => ({
    key: wave.id,
    weight: input.defaults
      .filter((item) => item.weekday === day && item.waveId === wave.id)
      .reduce((acc, item) => acc + item.quantity, 0),
    order: wave.sortOrder,
  }));

  if (weights.every((item) => item.weight === 0)) {
    const result: Record<string, number> = {};
    for (const wave of waves) {
      result[wave.id] = 0;
    }
    if (waves.length > 0) {
      const last = [...waves].sort((a, b) => b.sortOrder - a.sortOrder)[0];
      result[last.id] = total;
    }
    return result;
  }

  return splitLargestRemainder(total, weights);
}
