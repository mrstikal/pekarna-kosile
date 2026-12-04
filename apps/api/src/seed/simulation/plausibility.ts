import type { PricingDto } from '@bakery/contracts';
import type { PlanContext, ProductPlanDef } from '@bakery/domain';
import {
  addDays,
  buildDayPlan,
  isOpenDay,
  monthEnd,
  nextOpenDay,
  previousMonth,
  weekday,
} from '@bakery/domain';
import {
  dayClosureLines,
  ingredients,
  overheadEntries,
  planItems,
  products,
  reservationLines,
  reservations,
  standingOrderConflicts,
  stockMovements,
} from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, asc, eq, gte, lte, ne } from 'drizzle-orm';

export interface PlausibilityFailure {
  check: string;
  detail: string;
}

export interface PlausibilityResult {
  check: string;
  ok: boolean;
  detail?: string;
}

/** Checks that guard data correctness; the others (P3–P7) are statistical and vary with the date and randomness. */
export const CORRECTNESS_CHECKS = ['P1', 'P2'];

export type CheckMode = 'strict' | 'lenient';

/**
 * strict (seed CLI): every failed check is fatal. lenient (demo reset in a running stack, first start of the
 * container): only correctness checks are fatal; failed statistical checks are warnings, so a demo is never left
 * "failed" because of a random deviation (for example few Saturday reservations created in advance on a Friday).
 */
export function evaluateChecks(
  results: PlausibilityResult[],
  mode: CheckMode,
): { fatal: PlausibilityResult[]; warnings: PlausibilityResult[] } {
  const failed = results.filter((result) => !result.ok);
  if (mode === 'strict') {
    return { fatal: failed, warnings: [] };
  }
  return {
    fatal: failed.filter((result) => CORRECTNESS_CHECKS.includes(result.check)),
    warnings: failed.filter((result) => !CORRECTNESS_CHECKS.includes(result.check)),
  };
}

export interface PlausibilityDeps {
  db: Db;
  tenantId: string;
  today: string;
  ctx: PlanContext;
  pricing: PricingDto;
}

export async function runPlausibilityChecks(deps: PlausibilityDeps): Promise<PlausibilityResult[]> {
  const { db, tenantId, today, ctx, pricing } = deps;
  const failures: PlausibilityFailure[] = [];
  const from = addDays(today, -59);

  const movements = await db
    .select()
    .from(stockMovements)
    .where(eq(stockMovements.tenantId, tenantId))
    .orderBy(asc(stockMovements.ingredientId), asc(stockMovements.at));
  const balances = new Map<string, number>();
  for (const movement of movements) {
    const balance = (balances.get(movement.ingredientId) ?? 0) + movement.quantity;
    balances.set(movement.ingredientId, balance);
    if (balance < 0) {
      failures.push({
        check: 'P1',
        detail: `Záporný stav suroviny ${movement.ingredientId} (${balance}).`,
      });
      break;
    }
  }

  const planRows = await db
    .select()
    .from(planItems)
    .where(eq(planItems.tenantId, tenantId));
  const byDate = new Map<string, typeof planRows>();
  for (const row of planRows) {
    const list = byDate.get(row.date) ?? [];
    list.push(row);
    byDate.set(row.date, list);
  }
  const productById = new Map<string, ProductPlanDef>(
    ctx.products.map((product) => [product.id, product]),
  );
  for (const [date, rows] of byDate) {
    const nextRows = byDate.get(addDays(date, 1)) ?? [];
    const extraLaborMinutes = nextRows
      .filter((row) => productById.get(row.productId)?.prepDayBefore)
      .reduce((total, row) => {
        const product = productById.get(row.productId);
        return total + (product ? (row.plannedQty * product.prepLaborSeconds) / 60 : 0);
      }, 0);
    const plan = buildDayPlan(
      ctx,
      date,
      rows.map((row) => ({
        productId: row.productId,
        waveId: row.waveId,
        reserved: row.reservedQty,
        walkin: row.walkinQty,
        frozen: true,
        frozenPlanned: row.plannedQty,
      })),
      { capWalkin: false, applyFillUp: false, extraLaborMinutes },
    );
    const over = plan.ovenUsage.find((usage) => usage.usedMinutes > usage.availableMinutes);
    if (over) {
      failures.push({ check: 'P2', detail: `Kapacita pece nestačí ${date}.` });
      break;
    }
    if (plan.labor.usedMinutes > plan.labor.availableMinutes) {
      failures.push({ check: 'P2', detail: `Práce pekařů nestačí ${date}.` });
      break;
    }
  }

  const openDates = new Set<string>();
  for (let date = from; date <= today; date = addDays(date, 1)) {
    if (isOpenDay(date, ctx.calendar)) {
      openDates.add(date);
    }
  }
  const plannedTotal = planRows
    .filter((row) => openDates.has(row.date))
    .reduce((total, row) => total + row.plannedQty, 0);
  const reservationRows = await db
    .select({ date: reservations.date, status: reservations.status, quantity: reservationLines.quantity })
    .from(reservationLines)
    .innerJoin(reservations, eq(reservations.id, reservationLines.reservationId))
    .where(
      and(
        eq(reservations.tenantId, tenantId),
        gte(reservations.date, from),
        lte(reservations.date, today),
        ne(reservations.status, 'CANCELLED'),
      ),
    );
  const reservedTotal = reservationRows
    .filter((row) => openDates.has(row.date))
    .reduce((total, row) => total + row.quantity, 0);
  const reservedRatio = plannedTotal > 0 ? reservedTotal / plannedTotal : 0;
  if (reservedRatio < 0.35 || reservedRatio > 0.6) {
    failures.push({
      check: 'P3',
      detail: `Podíl rezervací ${reservedRatio.toFixed(3)} není v rozmezí 0,35–0,60.`,
    });
  }

  const closureRows = await db
    .select({
      date: dayClosureLines.date,
      productId: dayClosureLines.productId,
      leftoverQty: dayClosureLines.leftoverQty,
    })
    .from(dayClosureLines)
    .where(
      and(
        eq(dayClosureLines.tenantId, tenantId),
        gte(dayClosureLines.date, from),
        lte(dayClosureLines.date, today),
      ),
    );
  const closureDates = new Set(closureRows.map((row) => row.date));
  const plannedForClosures = planRows
    .filter((row) => closureDates.has(row.date))
    .reduce((total, row) => total + row.plannedQty, 0);
  const leftoverTotal = closureRows.reduce((total, row) => total + row.leftoverQty, 0);
  const leftoverRatio = plannedForClosures > 0 ? leftoverTotal / plannedForClosures : 0;
  if (leftoverRatio < 0.02 || leftoverRatio > 0.12) {
    failures.push({
      check: 'P4',
      detail: `Podíl zbytků ${leftoverRatio.toFixed(3)} není v rozmezí 0,02–0,12.`,
    });
  }

  const month = previousMonth(today.slice(0, 7));
  const monthFrom = `${month}-01`;
  const monthTo = monthEnd(month);
  const productRows = await db.select().from(products).where(eq(products.tenantId, tenantId));
  const productPrice = new Map(productRows.map((row) => [row.id, row]));
  const pickedUpRows = await db
    .select({
      productId: reservationLines.productId,
      quantity: reservationLines.quantity,
    })
    .from(reservationLines)
    .innerJoin(reservations, eq(reservations.id, reservationLines.reservationId))
    .where(
      and(
        eq(reservations.tenantId, tenantId),
        eq(reservations.status, 'PICKED_UP'),
        gte(reservations.date, monthFrom),
        lte(reservations.date, monthTo),
      ),
    );
  const pickedUpByProduct = new Map<string, number>();
  for (const row of pickedUpRows) {
    pickedUpByProduct.set(row.productId, (pickedUpByProduct.get(row.productId) ?? 0) + row.quantity);
  }
  const monthClosures = new Set(
    closureRows.filter((row) => row.date >= monthFrom && row.date <= monthTo).map((row) => row.date),
  );
  const monthPlan = new Map<string, number>();
  for (const row of planRows) {
    if (monthClosures.has(row.date)) {
      monthPlan.set(row.productId, (monthPlan.get(row.productId) ?? 0) + row.plannedQty);
    }
  }
  const monthLeftovers = new Map<string, number>();
  for (const row of closureRows) {
    if (monthClosures.has(row.date)) {
      monthLeftovers.set(row.productId, (monthLeftovers.get(row.productId) ?? 0) + row.leftoverQty);
    }
  }
  const ingredientRows = await db.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));
  const unitPrice = new Map(
    ingredientRows.map((row) => [row.id, row.packSize > 0 ? row.packPriceHalers / row.packSize : 0]),
  );
  const monthConsumption = await db
    .select({ ingredientId: stockMovements.ingredientId, quantity: stockMovements.quantity })
    .from(stockMovements)
    .where(
      and(
        eq(stockMovements.tenantId, tenantId),
        eq(stockMovements.type, 'CONSUMPTION'),
        gte(stockMovements.at, new Date(`${monthFrom}T00:00:00Z`)),
        lte(stockMovements.at, new Date(`${monthTo}T23:59:59Z`)),
      ),
    );
  const materialCost = monthConsumption.reduce(
    (total, row) => total + Math.abs(row.quantity) * (unitPrice.get(row.ingredientId) ?? 0),
    0,
  );
  let revenue = 0;
  for (const product of productRows) {
    const pickedUp = pickedUpByProduct.get(product.id) ?? 0;
    const planned = monthPlan.get(product.id) ?? 0;
    const leftover = monthLeftovers.get(product.id) ?? 0;
    const walkinSold = Math.max(0, planned - pickedUp - leftover);
    revenue +=
      (pickedUp + walkinSold) * (product.priceHalers / (1 + product.vatPermille / 1000));
  }
  const materialRatio = revenue > 0 ? materialCost / revenue : 0;
  if (materialRatio < 0.1 || materialRatio > 0.3) {
    failures.push({
      check: 'P5a',
      detail: `Podíl materiálu ${materialRatio.toFixed(3)} není v rozmezí 0,10–0,30.`,
    });
  }
  const overheadRows = await db
    .select()
    .from(overheadEntries)
    .where(and(eq(overheadEntries.tenantId, tenantId), eq(overheadEntries.month, month)));
  const overheadTotal = overheadRows.reduce((total, row) => total + row.amountHalers, 0);
  const marginRatio = revenue > 0 ? (revenue - materialCost - overheadTotal) / revenue : 0;
  if (marginRatio < 0 || marginRatio > 0.3) {
    failures.push({
      check: 'P5b',
      detail: `Čistá marže ${marginRatio.toFixed(3)} není v rozmezí 0,00–0,30.`,
    });
  }

  const belowTarget = pricing.products.filter((row) => row.belowTarget).length;
  if (belowTarget < 2) {
    failures.push({ check: 'P6', detail: `Pod cílem je jen ${belowTarget} výrobků.` });
  }

  const todayRows = await db
    .select({ id: reservations.id })
    .from(reservations)
    .where(
      and(
        eq(reservations.tenantId, tenantId),
        eq(reservations.date, today),
        ne(reservations.status, 'CANCELLED'),
      ),
    );
  const nextDate = nextOpenDay(today, ctx.calendar);
  const nextRows = nextDate
    ? await db
        .select({ id: reservations.id })
        .from(reservations)
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            eq(reservations.date, nextDate),
            ne(reservations.status, 'CANCELLED'),
          ),
        )
    : [];
  const conflictRows = await db
    .select({ id: standingOrderConflicts.id })
    .from(standingOrderConflicts)
    .where(
      and(
        eq(standingOrderConflicts.tenantId, tenantId),
        eq(standingOrderConflicts.resolved, false),
      ),
    );
  const todayOk = !isOpenDay(today, ctx.calendar) || todayRows.length >= 10;
  if (!todayOk || nextRows.length < 10 || conflictRows.length < 1) {
    failures.push({
      check: 'P7',
      detail: `Dnes ${todayRows.length}, příští den ${nextRows.length}, konflikty ${conflictRows.length}.`,
    });
  }

  if (failures.length > 0) {
    return failures.map((failure) => ({
      check: failure.check,
      ok: false,
      detail: failure.detail,
    }));
  }
  return [
    { check: 'P1', ok: true },
    { check: 'P2', ok: true },
    { check: 'P3', ok: true },
    { check: 'P4', ok: true },
    { check: 'P5a', ok: true },
    { check: 'P5b', ok: true },
    { check: 'P6', ok: true },
    { check: 'P7', ok: true },
  ];
}

export function nextWeekdayDate(date: string): string {
  return addDays(date, ((weekday(date) % 7) + 1));
}
