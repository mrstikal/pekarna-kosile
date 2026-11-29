import { formatQuantity } from './czech';
import type { DayPlan, PlanItem, PlanWarning } from './planning';
import { doughGramsPerPiece, RecipeBook } from './recipes';
import type { PlanContext, ProductPlanDef } from './types';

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

function productById(ctx: PlanContext, productId: string): ProductPlanDef | undefined {
  return ctx.products.find((product) => product.id === productId);
}

export function buildTimeline(
  ctx: PlanContext,
  book: RecipeBook,
  intermediateNames: Record<string, string>,
  plan: DayPlan,
  nextDayPrepItems: PlanItem[],
): { tasks: TimelineTask[]; warnings: PlanWarning[] } {
  const tasks: TimelineTask[] = [];
  const warnings: PlanWarning[] = [];

  for (const wave of ctx.waves) {
    const loads = plan.loadsByWave[wave.id] ?? [];
    if (loads.length === 0) {
      continue;
    }

    const resources = ctx.resources.filter((resource) => resource.kind === 'OVEN' || resource.kind === 'FRYER');
    for (const resource of resources) {
      const programs = ctx.programs
        .filter((program) => program.resourceId === resource.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const scheduled: { programName: string; cycleMinutes: number; entries: { productId: string; pieces: number }[] }[] = [];
      for (const program of programs) {
        for (const load of loads.filter((item) => item.programId === program.id)) {
          scheduled.push({
            programName: program.name,
            cycleMinutes: program.cycleMinutes,
            entries: load.entries.map((entry) => ({ productId: entry.productId, pieces: entry.pieces })),
          });
        }
      }

      let current = wave.ovenStartMinute;
      for (let index = 0; index < scheduled.length; index += 1) {
        const item = scheduled[index];
        const start = current;
        const end = start + item.cycleMinutes;
        tasks.push({
          key: `BAKE:${wave.code}:${resource.code}:${index + 1}`,
          kind: 'BAKE',
          resourceId: resource.id,
          waveId: wave.id,
          startMinute: start,
          endMinute: end,
          title: `${item.programName} – sázka ${index + 1}`,
          detail: item.entries
            .map((entry) => `${productById(ctx, entry.productId)?.name ?? entry.productId} ${entry.pieces} ks`)
            .join(', '),
        });
        if (end > wave.readyMinute) {
          warnings.push({
            code: 'OVEN_LATE',
            message: `Pečení ${item.programName} ve vlně ${wave.name} končí pozdě.`,
            waveId: wave.id,
          });
        }
        current = end;
      }
    }

    const doughEntries = new Map<
      string,
      { intermediateId: string; code: string; name: string; mixerResourceId: string; grams: number; order: number }
    >();
    for (const item of plan.items) {
      if (item.waveId !== wave.id || item.planned <= 0) {
        continue;
      }
      const product = productById(ctx, item.productId);
      if (!product || product.prepDayBefore) {
        continue;
      }
      for (const dough of doughGramsPerPiece(book, product.id)) {
        const existing = doughEntries.get(dough.intermediateId);
        if (existing) {
          existing.grams += item.planned * dough.grams;
          existing.order = Math.min(existing.order, product.sortOrder);
        } else {
          const intermediate = book.intermediates[dough.intermediateId];
          doughEntries.set(dough.intermediateId, {
            intermediateId: dough.intermediateId,
            code: intermediate?.code ?? dough.intermediateId,
            name: intermediate?.name ?? dough.intermediateId,
            mixerResourceId: dough.mixerResourceId,
            grams: item.planned * dough.grams,
            order: product.sortOrder,
          });
        }
      }
    }

    const mixerNow = new Map<string, number>();
    const doughList = [...doughEntries.values()].sort((a, b) =>
      a.order !== b.order ? a.order - b.order : a.intermediateId.localeCompare(b.intermediateId),
    );
    for (const dough of doughList) {
      const mixer = ctx.resources.find((resource) => resource.id === dough.mixerResourceId);
      if (!mixer || mixer.capacityUnits <= 0) {
        continue;
      }
      const grams = Math.round(dough.grams);
      const batches = Math.max(1, Math.ceil(grams / mixer.capacityUnits));
      const base = Math.floor(grams / batches);
      const first = base + (grams - base * batches);
      let current = mixerNow.get(mixer.id) ?? wave.startMinute;
      for (let n = 1; n <= batches; n += 1) {
        const batchGrams = n === 1 ? first : base;
        const start = current;
        const end = start + mixer.cycleMinutes;
        tasks.push({
          key: `MIX:${wave.code}:${dough.code}:${n}`,
          kind: 'MIX',
          resourceId: mixer.id,
          waveId: wave.id,
          startMinute: start,
          endMinute: end,
          title: `${intermediateNames[dough.intermediateId] ?? dough.name} – dávka ${n}/${batches} (${formatQuantity(batchGrams, 'g')})`,
          detail: '',
        });
        if (end > wave.ovenStartMinute + 30) {
          warnings.push({
            code: 'MIXER_LATE',
            message: `Hnětení ve vlně ${wave.name} končí pozdě.`,
            waveId: wave.id,
          });
        }
        current = end;
      }
      mixerNow.set(mixer.id, current);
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
      let shapingStart = wave.startMinute;
      if (doughs.length > 0) {
        const dough = doughs[0];
        const doughCode = book.intermediates[dough.intermediateId]?.code ?? dough.intermediateId;
        const mixTasks = tasks.filter(
          (task) =>
            task.kind === 'MIX' &&
            task.waveId === wave.id &&
            task.key.startsWith(`MIX:${wave.code}:${doughCode}:`),
        );
        if (mixTasks.length > 0) {
          shapingStart = Math.max(...mixTasks.map((task) => task.endMinute));
        }
      }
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
    .filter((entry) => entry.product !== undefined)
    .sort((a, b) => (a.product!.sortOrder - b.product!.sortOrder));
  let prepStart = ctx.settings.prepWindowStartMinute;
  for (const entry of prepList) {
    const duration = Math.ceil((entry.planned * entry.product!.prepLaborSeconds) / 60);
    tasks.push({
      key: `PREP:${entry.product!.code}`,
      kind: 'PREP',
      resourceId: null,
      waveId: null,
      startMinute: prepStart,
      endMinute: prepStart + duration,
      title: `Příprava na zítřek: ${entry.product!.name} ${entry.planned} ks`,
      detail: '',
    });
    prepStart += duration;
  }

  tasks.sort((a, b) => (a.startMinute !== b.startMinute ? a.startMinute - b.startMinute : a.key.localeCompare(b.key)));
  return { tasks, warnings };
}
