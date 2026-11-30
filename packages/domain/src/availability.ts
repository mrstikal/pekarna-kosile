import { laborMinutesAvailable } from './capacity';
import { isProducedOn } from './capacity';
import { cycleDeliveryDateFor } from './cycles';
import type { DemandLine, PlanItem } from './planning';
import { laborUsedMinutes, planFits } from './planning';
import { addDays, BusinessMoment, LocalDate } from './time';
import type { PlanContext, ProductPlanDef, SlotDef } from './types';

export interface DayDemand {
  date: LocalDate;
  lines: DemandLine[];
}

export interface AvailabilityInput {
  ctx: PlanContext;
  date: LocalDate;
  prev: DayDemand;
  day: DayDemand;
  next: DayDemand;
  closedItems: Record<string, Record<string, { planned: number; walkin: number }>>;
  closedCycles: Set<string>;
  currentReserved: Record<string, Record<string, number>>;
  walkinReleased: boolean;
}

function productById(ctx: PlanContext, productId: string): ProductPlanDef | undefined {
  return ctx.products.find((product) => product.id === productId);
}

function key(productId: string, waveId: string): string {
  return `${productId}|${waveId}`;
}

function plannedFor(ctx: PlanContext, line: DemandLine): number {
  if (line.frozen) {
    return line.frozenPlanned ?? line.reserved + line.walkin;
  }
  const product = productById(ctx, line.productId);
  const safety =
    product && product.isBasic ? Math.ceil((line.walkin * ctx.settings.walkinSafetyPermille) / 1000) : 0;
  return line.reserved + line.walkin + safety;
}

function makeItems(ctx: PlanContext, lines: DemandLine[]): PlanItem[] {
  return lines.map((line) => ({
    productId: line.productId,
    waveId: line.waveId,
    reserved: line.reserved,
    walkin: line.walkin,
    safety: line.frozen ? 0 : Math.max(0, plannedFor(ctx, line) - line.reserved - line.walkin),
    fillup: 0,
    planned: plannedFor(ctx, line),
    frozen: line.frozen,
  }));
}

function prepLaborOfItems(ctx: PlanContext, items: PlanItem[]): number {
  return items.reduce((total, item) => {
    const product = productById(ctx, item.productId);
    if (!product || !product.prepDayBefore) {
      return total;
    }
    return total + (item.planned * product.prepLaborSeconds) / 60;
  }, 0);
}

function extraLaborFromNext(ctx: PlanContext, next: DayDemand): number {
  const items = makeItems(ctx, next.lines);
  return prepLaborOfItems(ctx, items);
}

function fitsWithExtras(
  input: AvailabilityInput,
  items: PlanItem[],
  extras: Map<string, number>,
  candidateProductId: string,
): boolean {
  const combined = new Map<string, PlanItem>();
  for (const item of items) {
    combined.set(key(item.productId, item.waveId), { ...item });
  }
  for (const [itemKey, extra] of extras) {
    if (extra === 0) {
      continue;
    }
    const existing = combined.get(itemKey);
    if (existing) {
      existing.reserved += extra;
      if (!existing.frozen) {
        existing.planned += extra;
      }
      continue;
    }
    const separator = itemKey.indexOf('|');
    const productId = itemKey.slice(0, separator);
    const waveId = itemKey.slice(separator + 1);
    combined.set(itemKey, {
      productId,
      waveId,
      reserved: extra,
      walkin: 0,
      safety: 0,
      fillup: 0,
      planned: extra,
      frozen: false,
    });
  }
  const candidateItems = [...combined.values()];

  const extraLabor = extraLaborFromNext(input.ctx, input.next);
  if (!planFits(input.ctx, input.date, candidateItems, extraLabor)) {
    return false;
  }

  const prepItems = candidateItems.filter((item) => productById(input.ctx, item.productId)?.prepDayBefore);
  const candidateProduct = productById(input.ctx, candidateProductId);
  if (prepItems.length > 0 && candidateProduct?.prepDayBefore) {
    const previousAvailable = laborMinutesAvailable(input.prev.date, input.ctx);
    const previousUsed =
      laborUsedMinutes(input.ctx, makeItems(input.ctx, input.prev.lines), 0) +
      prepLaborOfItems(input.ctx, candidateItems);
    if (previousUsed > previousAvailable) {
      return false;
    }
  }

  return true;
}

function fitsWithAdditional(
  input: AvailabilityInput,
  items: PlanItem[],
  extras: Map<string, number>,
  productId: string,
  waveId: string,
  quantity: number,
): boolean {
  const map = new Map(extras);
  map.set(key(productId, waveId), (map.get(key(productId, waveId)) ?? 0) + quantity);
  return fitsWithExtras(input, items, map, productId);
}

function largestAdditional(
  input: AvailabilityInput,
  items: PlanItem[],
  extras: Map<string, number>,
  productId: string,
  waveId: string,
): number {
  if (!fitsWithAdditional(input, items, extras, productId, waveId, 0)) {
    return 0;
  }
  let low = 0;
  let high = 2000;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fitsWithAdditional(input, items, extras, productId, waveId, middle)) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low;
}

function closedFree(input: AvailabilityInput, product: ProductPlanDef, waveId: string): number | null {
  const closed = input.closedItems[product.id]?.[waveId];
  const cycleClosed = input.closedCycles.has(cycleDeliveryDateFor(input.date, product.prepDayBefore));
  if (!closed && !cycleClosed) {
    return null;
  }
  const reserved = input.currentReserved[product.id]?.[waveId] ?? 0;
  return Math.max(0, (closed?.planned ?? 0) - reserved - (input.walkinReleased ? 0 : (closed?.walkin ?? 0)));
}

export function availabilityForDay(input: AvailabilityInput): {
  free: Record<string, Record<string, number>>;
  reasons: Record<string, string | null>;
} {
  const items = makeItems(input.ctx, input.day.lines);
  const free: Record<string, Record<string, number>> = {};
  const reasons: Record<string, string | null> = {};

  for (const product of input.ctx.products) {
    const produced = isProducedOn(product, input.date, input.ctx);
    reasons[product.id] = produced.produced ? null : produced.reason;
    free[product.id] = {};
    for (const waveId of product.waveIds) {
      if (!produced.produced) {
        free[product.id][waveId] = 0;
        continue;
      }
      const closed = closedFree(input, product, waveId);
      if (closed !== null) {
        free[product.id][waveId] = closed;
      } else {
        free[product.id][waveId] = largestAdditional(
          input,
          items,
          new Map<string, number>(),
          product.id,
          waveId,
        );
      }
    }
  }

  return { free, reasons };
}

export function assignLines(
  input: AvailabilityInput,
  lines: { productId: string; quantity: number }[],
  slotStartMinute: number,
): {
  assigned: { productId: string; waveId: string; quantity: number }[];
  failed: { productId: string; requested: number; maxAvailable: number }[];
} {
  const items = makeItems(input.ctx, input.day.lines);
  const extras = new Map<string, number>();
  const assigned: { productId: string; waveId: string; quantity: number }[] = [];
  const failed: { productId: string; requested: number; maxAvailable: number }[] = [];

  for (const line of lines) {
    const product = productById(input.ctx, line.productId);
    if (!product) {
      failed.push({ productId: line.productId, requested: line.quantity, maxAvailable: 0 });
      continue;
    }

    const waves = input.ctx.waves
      .filter((wave) => product.waveIds.includes(wave.id) && wave.readyMinute <= slotStartMinute)
      .sort((a, b) => (b.readyMinute !== a.readyMinute ? b.readyMinute - a.readyMinute : b.sortOrder - a.sortOrder));

    let chosen: string | null = null;
    let maxAvailable = 0;

    for (const wave of waves) {
      const closed = closedFree(input, product, wave.id);
      if (closed !== null) {
        const acceptedHere = extras.get(key(product.id, wave.id)) ?? 0;
        const remaining = closed - acceptedHere;
        maxAvailable = Math.max(maxAvailable, remaining);
        if (remaining >= line.quantity) {
          chosen = wave.id;
          break;
        }
      } else {
        const additional = largestAdditional(input, items, extras, product.id, wave.id);
        maxAvailable = Math.max(maxAvailable, additional);
        if (additional >= line.quantity) {
          chosen = wave.id;
          break;
        }
      }
    }

    if (chosen) {
      assigned.push({ productId: product.id, waveId: chosen, quantity: line.quantity });
      extras.set(key(product.id, chosen), (extras.get(key(product.id, chosen)) ?? 0) + line.quantity);
    } else {
      failed.push({ productId: product.id, requested: line.quantity, maxAvailable });
    }
  }

  return { assigned, failed };
}

export function slotAvailability(
  input: AvailabilityInput,
  product: ProductPlanDef,
  slot: SlotDef,
  free: Record<string, Record<string, number>>,
  channel: 'ONLINE' | 'PHONE',
  now: BusinessMoment,
): number {
  const horizon =
    product.category === 'SEASONAL' ? input.ctx.settings.seasonalHorizonDays : input.ctx.settings.horizonDays;
  if (input.date > addDays(now.date, horizon)) {
    return 0;
  }
  if (channel === 'ONLINE' && input.date === now.date && slot.startMinute - now.minute < input.ctx.settings.sameDayLeadMinutes) {
    return 0;
  }
  if (channel === 'PHONE' && input.date === now.date && now.minute >= slot.endMinute) {
    return 0;
  }

  const available = input.ctx.waves
    .filter((wave) => product.waveIds.includes(wave.id) && wave.readyMinute <= slot.startMinute)
    .reduce((max, wave) => Math.max(max, free[product.id]?.[wave.id] ?? 0), 0);

  return channel === 'ONLINE' ? Math.min(available, input.ctx.settings.onlineMaxLineQty) : available;
}
