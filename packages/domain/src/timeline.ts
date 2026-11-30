import { formatQuantity } from './czech';
import type { DayPlan, PlanItem, PlanWarning } from './planning';
import { doughGramsPerPiece, RecipeBook } from './recipes';
import { formatMinute } from './time';
import type { PlanContext, ProductPlanDef, ResourceDef, WaveDef } from './types';

export interface TimelineTask {
  key: string;
  kind: 'MIX' | 'BAKE' | 'SHAPE' | 'PREP';
  resourceId: string | null;
  waveId: string | null;
  startMinute: number;
  endMinute: number;
  title: string;
  detail: string;
}

interface OvenSlot {
  resource: ResourceDef;
  programName: string;
  cycleMinutes: number;
  entries: { productId: string; pieces: number }[];
  resourceIndex: number;
  programIndex: number;
  naiveStart: number;
}

interface DoughNeed {
  intermediateId: string;
  code: string;
  name: string;
  mixerResourceId: string;
  grams: number;
  needBy: number;
  order: number;
}

function productById(ctx: PlanContext, productId: string): ProductPlanDef | undefined {
  return ctx.products.find((product) => product.id === productId);
}

/** Oven and fryer loads of one wave in packing order, with the start they would have without waiting for dough. */
function ovenSequence(ctx: PlanContext, plan: DayPlan, wave: WaveDef): OvenSlot[] {
  const loads = plan.loadsByWave[wave.id] ?? [];
  const resources = ctx.resources
    .filter((resource) => resource.kind === 'OVEN' || resource.kind === 'FRYER')
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const slots: OvenSlot[] = [];
  for (const resource of resources) {
    const programs = ctx.programs
      .filter((program) => program.resourceId === resource.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    let naive = wave.ovenStartMinute;
    let resourceIndex = 0;
    for (const program of programs) {
      let programIndex = 0;
      const programLoads = loads.filter((load) => load.programId === program.id).sort((a, b) => a.index - b.index);
      for (const load of programLoads) {
        resourceIndex += 1;
        programIndex += 1;
        slots.push({
          resource,
          programName: program.name,
          cycleMinutes: program.cycleMinutes,
          entries: load.entries.map((entry) => ({ productId: entry.productId, pieces: entry.pieces })),
          resourceIndex,
          programIndex,
          naiveStart: naive,
        });
        naive += program.cycleMinutes;
      }
    }
  }
  return slots;
}

/** Doughs mixed for a wave (prep-day-before products are mixed the previous afternoon), ordered by when the ovens need them. */
function doughNeeds(ctx: PlanContext, book: RecipeBook, plan: DayPlan, wave: WaveDef, slots: OvenSlot[]): DoughNeed[] {
  const needs = new Map<string, DoughNeed>();
  for (const item of plan.items) {
    if (item.waveId !== wave.id || item.planned <= 0) {
      continue;
    }
    const product = productById(ctx, item.productId);
    if (!product || product.prepDayBefore) {
      continue;
    }
    const firstUse = slots
      .filter((slot) => slot.entries.some((entry) => entry.productId === product.id))
      .reduce((min, slot) => Math.min(min, slot.naiveStart), Number.POSITIVE_INFINITY);
    for (const dough of doughGramsPerPiece(book, product.id)) {
      const existing = needs.get(dough.intermediateId);
      if (existing) {
        existing.grams += item.planned * dough.grams;
        existing.needBy = Math.min(existing.needBy, firstUse);
        existing.order = Math.min(existing.order, product.sortOrder);
      } else {
        const intermediate = book.intermediates[dough.intermediateId];
        needs.set(dough.intermediateId, {
          intermediateId: dough.intermediateId,
          code: intermediate?.code ?? dough.intermediateId,
          name: intermediate?.name ?? dough.intermediateId,
          mixerResourceId: dough.mixerResourceId,
          grams: item.planned * dough.grams,
          needBy: firstUse,
          order: product.sortOrder,
        });
      }
    }
  }
  return [...needs.values()].sort((a, b) =>
    a.needBy !== b.needBy
      ? a.needBy - b.needBy
      : a.order !== b.order
        ? a.order - b.order
        : a.code.localeCompare(b.code),
  );
}

/**
 * B6.7. Mixers work continuously through the day: a wave's doughs start at the earliest when the mixer is free and
 * not before `wave.startMinute`, in the order the ovens need them. An oven load starts when the oven is free and
 * the doughs of its products are mixed. At most one warning per wave and oven.
 */
export function buildTimeline(
  ctx: PlanContext,
  book: RecipeBook,
  intermediateNames: Record<string, string>,
  plan: DayPlan,
  nextDayPrepItems: PlanItem[],
): { tasks: TimelineTask[]; warnings: PlanWarning[] } {
  const tasks: TimelineTask[] = [];
  const warnings: PlanWarning[] = [];
  const mixerFree = new Map<string, number>();
  const waves = [...ctx.waves].sort((a, b) => a.sortOrder - b.sortOrder);

  for (const wave of waves) {
    const slots = ovenSequence(ctx, plan, wave);
    const doughReady = new Map<string, number>();

    for (const dough of doughNeeds(ctx, book, plan, wave, slots)) {
      const mixer = ctx.resources.find((resource) => resource.id === dough.mixerResourceId);
      if (!mixer || mixer.capacityUnits <= 0) {
        continue;
      }
      const grams = Math.round(dough.grams);
      const batches = Math.max(1, Math.ceil(grams / mixer.capacityUnits));
      const base = Math.floor(grams / batches);
      const first = base + (grams - base * batches);
      let current = Math.max(mixerFree.get(mixer.id) ?? wave.startMinute, wave.startMinute);
      for (let n = 1; n <= batches; n += 1) {
        const start = current;
        const end = start + mixer.cycleMinutes;
        tasks.push({
          key: `MIX:${wave.code}:${dough.code}:${n}`,
          kind: 'MIX',
          resourceId: mixer.id,
          waveId: wave.id,
          startMinute: start,
          endMinute: end,
          title: `${intermediateNames[dough.intermediateId] ?? dough.name} – dávka ${n}/${batches} (${formatQuantity(n === 1 ? first : base, 'g')})`,
          detail: mixer.name,
        });
        current = end;
      }
      mixerFree.set(mixer.id, current);
      doughReady.set(dough.intermediateId, current);
    }

    const ovenFree = new Map<string, number>();
    const lastEnd = new Map<string, { end: number; waited: boolean }>();
    for (const slot of slots) {
      let doughAt = Number.NEGATIVE_INFINITY;
      for (const entry of slot.entries) {
        const product = productById(ctx, entry.productId);
        if (!product || product.prepDayBefore) {
          continue;
        }
        for (const dough of doughGramsPerPiece(book, product.id)) {
          doughAt = Math.max(doughAt, doughReady.get(dough.intermediateId) ?? Number.NEGATIVE_INFINITY);
        }
      }
      const free = ovenFree.get(slot.resource.id) ?? wave.ovenStartMinute;
      const start = Math.max(free, doughAt);
      const end = start + slot.cycleMinutes;
      tasks.push({
        key: `BAKE:${wave.code}:${slot.resource.code}:${slot.resourceIndex}`,
        kind: 'BAKE',
        resourceId: slot.resource.id,
        waveId: wave.id,
        startMinute: start,
        endMinute: end,
        title: `${slot.programName} – sázka ${slot.programIndex}`,
        detail: `${slot.resource.name}: ${slot.entries
          .map((entry) => `${productById(ctx, entry.productId)?.name ?? entry.productId} ${entry.pieces} ks`)
          .join(', ')}`,
      });
      ovenFree.set(slot.resource.id, end);
      const previous = lastEnd.get(slot.resource.id);
      lastEnd.set(slot.resource.id, { end, waited: (previous?.waited ?? false) || start > free });
    }

    for (const resource of ctx.resources) {
      const last = lastEnd.get(resource.id);
      if (!last || last.end <= wave.readyMinute) {
        continue;
      }
      const cause = last.waited
        ? 'Pec čeká na zadělání těsta. Začátek přípravy těsta pro vlnu lze posunout dřív v Provozu, nebo snižte množství pro pult.'
        : 'Sázky se do vlny nevejdou. Snižte množství pro pult.';
      warnings.push({
        code: 'OVEN_LATE',
        message: `${resource.name}: vlna ${wave.name} bude upečená až v ${formatMinute(last.end)}, má být hotová v ${formatMinute(wave.readyMinute)}. ${cause}`,
        waveId: wave.id,
      });
    }

    for (const item of plan.items) {
      if (item.waveId !== wave.id || item.planned <= 0) {
        continue;
      }
      const product = productById(ctx, item.productId);
      if (!product) {
        continue;
      }
      const doughs = doughGramsPerPiece(book, product.id);
      const shapingStart = doughs.length > 0 ? (doughReady.get(doughs[0].intermediateId) ?? wave.startMinute) : wave.startMinute;
      const duration = Math.ceil((item.planned * product.laborSeconds) / 60);
      tasks.push({
        key: `SHAPE:${wave.code}:${product.code}`,
        kind: 'SHAPE',
        resourceId: null,
        waveId: wave.id,
        startMinute: shapingStart,
        endMinute: shapingStart + duration,
        title: `${product.name} – tvarování`,
        detail: `${item.planned} ks`,
      });
    }
  }

  const prepByProduct = new Map<string, number>();
  for (const item of nextDayPrepItems) {
    if (item.planned <= 0) {
      continue;
    }
    prepByProduct.set(item.productId, (prepByProduct.get(item.productId) ?? 0) + item.planned);
  }
  const prepList = [...prepByProduct.entries()]
    .map(([productId, planned]) => ({ productId, planned, product: productById(ctx, productId) }))
    .filter((entry): entry is { productId: string; planned: number; product: ProductPlanDef } => entry.product !== undefined)
    .sort((a, b) => a.product.sortOrder - b.product.sortOrder);
  let prepStart = ctx.settings.prepWindowStartMinute;
  for (const entry of prepList) {
    const duration = Math.ceil((entry.planned * entry.product.prepLaborSeconds) / 60);
    tasks.push({
      key: `PREP:${entry.product.code}`,
      kind: 'PREP',
      resourceId: null,
      waveId: null,
      startMinute: prepStart,
      endMinute: prepStart + duration,
      title: `Příprava na zítřek: ${entry.product.name} ${entry.planned} ks`,
      detail: '',
    });
    prepStart += duration;
  }

  tasks.sort((a, b) => (a.startMinute !== b.startMinute ? a.startMinute - b.startMinute : a.key.localeCompare(b.key)));
  return { tasks, warnings };
}
