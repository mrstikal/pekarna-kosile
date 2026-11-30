import { Inject, Injectable } from '@nestjs/common';
import type { DayDemand, DemandLine, Observation, PlanContext, ProductPlanDef } from '@bakery/domain';
import { cycleDeliveryDateFor, forecastWalkin, isProducedOn, weekday as weekdayOf } from '@bakery/domain';
import {
  dayClosureLines,
  orderCycles,
  planItems,
  productDefaults,
  productionDays,
  reservationLines,
  reservations,
  walkinOverrides,
} from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq, inArray, isNotNull, lt } from 'drizzle-orm';
import { DB } from '../db/db.tokens';

const ACTIVE_RESERVATION_STATUSES = ['CONFIRMED', 'READY', 'PICKED_UP'] as const;

function lineKey(productId: string, waveId: string): string {
  return `${productId}|${waveId}`;
}

@Injectable()
export class DemandService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async observations(
    tenantId: string,
    productIds: string[],
    beforeDate: string,
    weekdayNumber: number,
    tx?: Tx,
  ): Promise<Observation[]> {
    if (productIds.length === 0) {
      return [];
    }
    const db = tx ?? this.db;
    const closedDays = await db
      .select()
      .from(productionDays)
      .where(
        and(
          eq(productionDays.tenantId, tenantId),
          isNotNull(productionDays.closureSubmittedAt),
          lt(productionDays.date, beforeDate),
        ),
      );
    const dates = closedDays.filter((row) => weekdayOf(row.date) === weekdayNumber).map((row) => row.date);
    if (dates.length === 0) {
      return [];
    }

    const itemRows = await db
      .select()
      .from(planItems)
      .where(
        and(
          eq(planItems.tenantId, tenantId),
          inArray(planItems.date, dates),
          inArray(planItems.productId, productIds),
        ),
      );
    const pickedRows = await db
      .select({
        date: reservations.date,
        productId: reservationLines.productId,
        quantity: reservationLines.quantity,
      })
      .from(reservationLines)
      .innerJoin(reservations, eq(reservationLines.reservationId, reservations.id))
      .where(
        and(
          eq(reservationLines.tenantId, tenantId),
          eq(reservations.status, 'PICKED_UP'),
          inArray(reservations.date, dates),
          inArray(reservationLines.productId, productIds),
        ),
      );
    const closureRows = await db
      .select()
      .from(dayClosureLines)
      .where(
        and(
          eq(dayClosureLines.tenantId, tenantId),
          inArray(dayClosureLines.date, dates),
          inArray(dayClosureLines.productId, productIds),
        ),
      );

    const planned = new Map<string, number>();
    const seen = new Set<string>();
    for (const row of itemRows) {
      const key = `${row.date}|${row.productId}`;
      planned.set(key, (planned.get(key) ?? 0) + row.plannedQty);
      seen.add(key);
    }
    const pickedUp = new Map<string, number>();
    for (const row of pickedRows) {
      const key = `${row.date}|${row.productId}`;
      pickedUp.set(key, (pickedUp.get(key) ?? 0) + row.quantity);
      seen.add(key);
    }
    const closures = new Map<string, { leftover: number; soldOutMinute: number | null }>();
    for (const row of closureRows) {
      const key = `${row.date}|${row.productId}`;
      closures.set(key, { leftover: row.leftoverQty, soldOutMinute: row.soldOutMinute });
      seen.add(key);
    }

    const observations: Observation[] = [];
    for (const key of seen) {
      const [date, productId] = key.split('|');
      const closure = closures.get(key);
      observations.push({
        date,
        productId,
        planned: planned.get(key) ?? 0,
        pickedUp: pickedUp.get(key) ?? 0,
        leftover: closure?.leftover ?? 0,
        soldOutMinute: closure?.soldOutMinute ?? null,
      });
    }

    const byProduct = new Map<string, Observation[]>();
    for (const observation of observations) {
      const list = byProduct.get(observation.productId) ?? [];
      list.push(observation);
      byProduct.set(observation.productId, list);
    }
    const result: Observation[] = [];
    for (const list of byProduct.values()) {
      list.sort((a, b) => b.date.localeCompare(a.date));
      result.push(...list.slice(0, 6));
    }
    return result;
  }

  async forecast(
    tenantId: string,
    date: string,
    product: ProductPlanDef,
    ctx: PlanContext,
    tx?: Tx,
  ): Promise<Record<string, number>> {
    const db = tx ?? this.db;
    const defaultRows = await db
      .select()
      .from(productDefaults)
      .where(and(eq(productDefaults.tenantId, tenantId), eq(productDefaults.productId, product.id)));
    const overrideRows = await db
      .select()
      .from(walkinOverrides)
      .where(
        and(
          eq(walkinOverrides.tenantId, tenantId),
          eq(walkinOverrides.date, date),
          eq(walkinOverrides.productId, product.id),
        ),
      );
    const observations = await this.observations(tenantId, [product.id], date, weekdayOf(date), tx);

    const result = forecastWalkin({
      date,
      product,
      waves: ctx.waves,
      observations,
      defaults: defaultRows.map((row) => ({
        weekday: row.weekday,
        waveId: row.waveId,
        quantity: row.quantity,
      })),
      openingMinute: ctx.settings.openingMinute,
      closingMinute: ctx.settings.closingMinute,
    });

    for (const override of overrideRows) {
      if (product.waveIds.includes(override.waveId)) {
        result[override.waveId] = override.quantity;
      }
    }
    return result;
  }

  async currentReserved(tenantId: string, date: string, tx?: Tx): Promise<Record<string, Record<string, number>>> {
    const db = tx ?? this.db;
    const rows = await db
      .select({
        productId: reservationLines.productId,
        waveId: reservationLines.waveId,
        quantity: reservationLines.quantity,
      })
      .from(reservationLines)
      .innerJoin(reservations, eq(reservationLines.reservationId, reservations.id))
      .where(
        and(
          eq(reservationLines.tenantId, tenantId),
          eq(reservations.date, date),
          inArray(reservations.status, [...ACTIVE_RESERVATION_STATUSES]),
        ),
      );
    const result: Record<string, Record<string, number>> = {};
    for (const row of rows) {
      result[row.productId] ??= {};
      result[row.productId][row.waveId] = (result[row.productId][row.waveId] ?? 0) + row.quantity;
    }
    return result;
  }

  private async forecastsForDay(
    tenantId: string,
    date: string,
    ctx: PlanContext,
    tx?: Tx,
  ): Promise<Map<string, Record<string, number>>> {
    const db = tx ?? this.db;
    const defaultRows = await db
      .select()
      .from(productDefaults)
      .where(eq(productDefaults.tenantId, tenantId));
    const overrideRows = await db
      .select()
      .from(walkinOverrides)
      .where(and(eq(walkinOverrides.tenantId, tenantId), eq(walkinOverrides.date, date)));
    const observations = await this.observations(
      tenantId,
      ctx.products.map((product) => product.id),
      date,
      weekdayOf(date),
      tx,
    );

    const defaultsByProduct = new Map<string, { weekday: number; waveId: string; quantity: number }[]>();
    for (const row of defaultRows) {
      const list = defaultsByProduct.get(row.productId) ?? [];
      list.push({ weekday: row.weekday, waveId: row.waveId, quantity: row.quantity });
      defaultsByProduct.set(row.productId, list);
    }
    const overridesByProduct = new Map<string, typeof overrideRows>();
    for (const row of overrideRows) {
      const list = overridesByProduct.get(row.productId) ?? [];
      list.push(row);
      overridesByProduct.set(row.productId, list);
    }
    const observationsByProduct = new Map<string, Observation[]>();
    for (const observation of observations) {
      const list = observationsByProduct.get(observation.productId) ?? [];
      list.push(observation);
      observationsByProduct.set(observation.productId, list);
    }

    const forecasts = new Map<string, Record<string, number>>();
    for (const product of ctx.products) {
      const forecast = forecastWalkin({
        date,
        product,
        waves: ctx.waves,
        observations: observationsByProduct.get(product.id) ?? [],
        defaults: defaultsByProduct.get(product.id) ?? [],
        openingMinute: ctx.settings.openingMinute,
        closingMinute: ctx.settings.closingMinute,
      });
      for (const override of overridesByProduct.get(product.id) ?? []) {
        if (product.waveIds.includes(override.waveId)) {
          forecast[override.waveId] = override.quantity;
        }
      }
      forecasts.set(product.id, forecast);
    }
    return forecasts;
  }

  async dayDemand(tenantId: string, date: string, ctx: PlanContext, tx?: Tx): Promise<DayDemand> {
    const db = tx ?? this.db;
    const itemRows = await db
      .select()
      .from(planItems)
      .where(and(eq(planItems.tenantId, tenantId), eq(planItems.date, date)));
    const cycles = await db
      .select({ deliveryDate: orderCycles.deliveryDate })
      .from(orderCycles)
      .where(eq(orderCycles.tenantId, tenantId));
    const reserved = await this.currentReserved(tenantId, date, tx);
    const closedCycles = new Set(cycles.map((row) => row.deliveryDate));
    const items = new Map(itemRows.map((row) => [lineKey(row.productId, row.waveId), row]));

    let forecasts: Map<string, Record<string, number>> | null = null;
    const lines: DemandLine[] = [];
    for (const product of ctx.products) {
      if (closedCycles.has(cycleDeliveryDateFor(date, product.prepDayBefore))) {
        for (const waveId of product.waveIds) {
          const item = items.get(lineKey(product.id, waveId));
          if (!item) {
            continue;
          }
          lines.push({
            productId: product.id,
            waveId,
            reserved: item.reservedQty,
            walkin: item.walkinQty,
            frozen: true,
            frozenPlanned: item.plannedQty,
          });
        }
        continue;
      }
      if (!isProducedOn(product, date, ctx).produced) {
        continue;
      }
      if (!forecasts) {
        forecasts = await this.forecastsForDay(tenantId, date, ctx, tx);
      }
      const forecast = forecasts.get(product.id) ?? {};
      for (const waveId of product.waveIds) {
        lines.push({
          productId: product.id,
          waveId,
          reserved: reserved[product.id]?.[waveId] ?? 0,
          walkin: forecast[waveId] ?? 0,
          frozen: false,
        });
      }
    }

    return { date, lines };
  }
}
