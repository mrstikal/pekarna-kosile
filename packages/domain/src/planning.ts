import { laborMinutesAvailable } from './capacity';
import type { Load } from './packing';
import { ovenUsage, packWave, waveFits } from './packing';
import { LocalDate } from './time';
import type { PlanContext, ProductPlanDef, WaveDef } from './types';

export interface DemandLine {
  productId: string;
  waveId: string;
  reserved: number;
  walkin: number;
  frozen: boolean;
  frozenPlanned?: number;
}

export interface PlanItem {
  productId: string;
  waveId: string;
  reserved: number;
  walkin: number;
  safety: number;
  fillup: number;
  planned: number;
  frozen: boolean;
}

export interface PlanWarning {
  code: 'WALKIN_CAPPED' | 'OVER_CAPACITY' | 'MIXER_LATE' | 'OVEN_LATE';
  message: string;
  productId?: string;
  waveId?: string;
}

export interface DayPlan {
  date: LocalDate;
  items: PlanItem[];
  loadsByWave: Record<string, Load[]>;
  ovenUsage: { waveId: string; resourceId: string; usedMinutes: number; availableMinutes: number }[];
  labor: { usedMinutes: number; availableMinutes: number };
  warnings: PlanWarning[];
}

function productById(ctx: PlanContext, productId: string): ProductPlanDef | undefined {
  return ctx.products.find((product) => product.id === productId);
}

function waveById(ctx: PlanContext, waveId: string): WaveDef | undefined {
  return ctx.waves.find((wave) => wave.id === waveId);
}

export function laborUsedMinutes(ctx: PlanContext, items: PlanItem[], extraLaborMinutes: number): number {
  return (
    items.reduce((total, item) => {
      const product = productById(ctx, item.productId);
      return total + (product ? (item.planned * product.laborSeconds) / 60 : 0);
    }, 0) + extraLaborMinutes
  );
}

function quantitiesByWave(ctx: PlanContext, items: PlanItem[]): Record<string, Record<string, number>> {
  const result: Record<string, Record<string, number>> = {};
  for (const wave of ctx.waves) {
    result[wave.id] = {};
  }
  for (const item of items) {
    if (item.planned <= 0) {
      continue;
    }
    if (!result[item.waveId]) {
      result[item.waveId] = {};
    }
    result[item.waveId][item.productId] = (result[item.waveId][item.productId] ?? 0) + item.planned;
  }
  return result;
}

function wavesFit(ctx: PlanContext, items: PlanItem[]): boolean {
  const quantities = quantitiesByWave(ctx, items);
  for (const wave of ctx.waves) {
    const map = quantities[wave.id];
    if (!map || Object.keys(map).length === 0) {
      continue;
    }
    const loads = packWave(ctx, map);
    if (!waveFits(ctx, wave, loads)) {
      return false;
    }
  }
  return true;
}

export function planFits(ctx: PlanContext, date: LocalDate, items: PlanItem[], extraLaborMinutes: number): boolean {
  return wavesFit(ctx, items) && laborUsedMinutes(ctx, items, extraLaborMinutes) <= laborMinutesAvailable(date, ctx);
}

function reductionOrder(ctx: PlanContext, items: PlanItem[]): PlanItem[] {
  const sorted = [...items].sort((a, b) => {
    const productA = productById(ctx, a.productId)?.sortOrder ?? 0;
    const productB = productById(ctx, b.productId)?.sortOrder ?? 0;
    if (productA !== productB) {
      return productB - productA;
    }
    const waveA = waveById(ctx, a.waveId)?.sortOrder ?? 0;
    const waveB = waveById(ctx, b.waveId)?.sortOrder ?? 0;
    return waveB - waveA;
  });
  return sorted;
}

function pickCappingCandidate(ctx: PlanContext, items: PlanItem[]): { item: PlanItem; field: 'safety' | 'walkin' } | null {
  const ordered = reductionOrder(ctx, items).filter((item) => !item.frozen);
  for (const item of ordered) {
    if (item.safety > 0) {
      return { item, field: 'safety' };
    }
  }
  for (const item of ordered) {
    const product = productById(ctx, item.productId);
    if (product && !product.isBasic && item.walkin > 0) {
      return { item, field: 'walkin' };
    }
  }
  for (const item of ordered) {
    const product = productById(ctx, item.productId);
    if (product && product.isBasic && item.walkin > 0) {
      return { item, field: 'walkin' };
    }
  }
  return null;
}

function overCapacityResource(ctx: PlanContext, items: PlanItem[]): string {
  const quantities = quantitiesByWave(ctx, items);
  for (const wave of ctx.waves) {
    const map = quantities[wave.id];
    if (!map || Object.keys(map).length === 0) {
      continue;
    }
    const usage = ovenUsage(ctx, wave, packWave(ctx, map));
    const over = usage.find((item) => item.usedMinutes > item.availableMinutes);
    if (over) {
      const resource = ctx.resources.find((item) => item.id === over.resourceId);
      return resource?.name ?? over.resourceId;
    }
  }
  return 'kapacita';
}

export function buildDayPlan(
  ctx: PlanContext,
  date: LocalDate,
  demand: DemandLine[],
  opts: { capWalkin: boolean; applyFillUp: boolean; extraLaborMinutes: number },
): DayPlan {
  const warnings: PlanWarning[] = [];
  const items: PlanItem[] = demand.map((line) => {
    if (line.frozen) {
      const planned = line.frozenPlanned ?? line.reserved + line.walkin;
      return {
        productId: line.productId,
        waveId: line.waveId,
        reserved: line.reserved,
        walkin: line.walkin,
        safety: 0,
        fillup: 0,
        planned,
        frozen: true,
      };
    }
    const product = productById(ctx, line.productId);
    const safety =
      product && product.isBasic ? Math.ceil((line.walkin * ctx.settings.walkinSafetyPermille) / 1000) : 0;
    return {
      productId: line.productId,
      waveId: line.waveId,
      reserved: line.reserved,
      walkin: line.walkin,
      safety,
      fillup: 0,
      planned: line.reserved + line.walkin + safety,
      frozen: false,
    };
  });

  const reducedByProduct = new Map<string, number>();
  if (opts.capWalkin && !planFits(ctx, date, items, opts.extraLaborMinutes)) {
    while (!planFits(ctx, date, items, opts.extraLaborMinutes)) {
      const candidate = pickCappingCandidate(ctx, items);
      if (!candidate) {
        break;
      }
      if (candidate.field === 'safety') {
        candidate.item.safety -= 1;
      } else {
        candidate.item.walkin -= 1;
      }
      candidate.item.planned -= 1;
      reducedByProduct.set(
        candidate.item.productId,
        (reducedByProduct.get(candidate.item.productId) ?? 0) + 1,
      );
    }

    for (const [productId, reduced] of reducedByProduct) {
      const product = productById(ctx, productId);
      warnings.push({
        code: 'WALKIN_CAPPED',
        message: `U výrobku ${product?.name ?? productId} bylo kvůli kapacitě sníženo množství pro pult o ${reduced} ks.`,
        productId,
      });
    }

    if (!planFits(ctx, date, items, opts.extraLaborMinutes)) {
      warnings.push({
        code: 'OVER_CAPACITY',
        message: `Rezervace překračují kapacitu: ${overCapacityResource(ctx, items)}.`,
      });
    }
  }

  if (opts.applyFillUp) {
    let stopped = false;
    for (const wave of ctx.waves) {
      if (stopped) {
        break;
      }
      const quantities = quantitiesByWave(ctx, items)[wave.id] ?? {};
      if (Object.keys(quantities).length === 0) {
        continue;
      }
      const loads = packWave(ctx, quantities);
      const programs = [...ctx.programs].sort((a, b) => a.sortOrder - b.sortOrder);
      for (const program of programs) {
        if (stopped) {
          break;
        }
        const programLoads = loads.filter((load) => load.programId === program.id);
        if (programLoads.length === 0) {
          continue;
        }
        const last = programLoads[programLoads.length - 1];
        let freeUnits = last.capacityUnits - last.usedUnits;
        if (freeUnits <= 0) {
          continue;
        }
        const candidates = ctx.products
          .filter(
            (product) =>
              product.programId === program.id &&
              product.fillUpAllowed &&
              items.some((item) => item.productId === product.id && item.waveId === wave.id && !item.frozen && item.planned > 0),
          )
          .sort((a, b) => a.sortOrder - b.sortOrder);
        if (candidates.length === 0) {
          continue;
        }
        let index = 0;
        while (freeUnits > 0 && !stopped) {
          const product = candidates[index % candidates.length];
          index += 1;
          const item = items.find(
            (candidate) => candidate.productId === product.id && candidate.waveId === wave.id && !candidate.frozen,
          )!;
          item.fillup += product.piecesPerUnit;
          item.planned += product.piecesPerUnit;
          if (laborUsedMinutes(ctx, items, opts.extraLaborMinutes) > laborMinutesAvailable(date, ctx)) {
            item.fillup -= product.piecesPerUnit;
            item.planned -= product.piecesPerUnit;
            stopped = true;
            break;
          }
          freeUnits -= 1;
        }
      }
    }
  }

  const loadsByWave: Record<string, Load[]> = {};
  const usage: DayPlan['ovenUsage'] = [];
  const waveQuantities = quantitiesByWave(ctx, items);
  for (const wave of ctx.waves) {
    const map = waveQuantities[wave.id];
    if (!map || Object.keys(map).length === 0) {
      continue;
    }
    const loads = packWave(ctx, map);
    loadsByWave[wave.id] = loads;
    for (const entry of ovenUsage(ctx, wave, loads)) {
      usage.push({ waveId: wave.id, ...entry });
    }
  }

  return {
    date,
    items,
    loadsByWave,
    ovenUsage: usage,
    labor: {
      usedMinutes: laborUsedMinutes(ctx, items, opts.extraLaborMinutes),
      availableMinutes: laborMinutesAvailable(date, ctx),
    },
    warnings,
  };
}
