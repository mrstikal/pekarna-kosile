import { Inject, Injectable } from '@nestjs/common';
import type { DemandLine, PlanContext, ProductPlanDef } from '@bakery/domain';
import {
  addDays,
  buildDayPlan,
  cycleCloseMoment,
  cycleDeliveryDateFor,
  isMomentReached,
  isOpenDay,
  isProducedOn,
} from '@bakery/domain';
import { orderCycles, planItems, purchaseOrders, tenantSettings } from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { lockDays } from '../db/locks';
import { PurchaseOrdersService } from '../inventory/purchase-orders.service';
import { TenantService } from '../tenancy/tenant.service';
import { DemandService } from './demand.service';
import { PlanContextService } from './plan-context.service';

type OrderCycleRow = typeof orderCycles.$inferSelect;

@Injectable()
export class CyclesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly demand: DemandService,
    private readonly planContext: PlanContextService,
    private readonly clock: ClockService,
    private readonly tenantService: TenantService,
    private readonly purchaseOrders: PurchaseOrdersService,
  ) {}

  async isClosed(tenantId: string, deliveryDate: string, tx?: Tx): Promise<boolean> {
    const db = tx ?? this.db;
    const rows = await db
      .select({ id: orderCycles.id })
      .from(orderCycles)
      .where(and(eq(orderCycles.tenantId, tenantId), eq(orderCycles.deliveryDate, deliveryDate)))
      .limit(1);
    return rows.length > 0;
  }

  async productDayClosed(
    tenantId: string,
    product: Pick<ProductPlanDef, 'prepDayBefore'>,
    date: string,
    tx?: Tx,
  ): Promise<boolean> {
    return this.isClosed(tenantId, cycleDeliveryDateFor(date, product.prepDayBefore), tx);
  }

  private async findCycle(tenantId: string, deliveryDate: string, tx: Tx): Promise<OrderCycleRow | null> {
    const rows = await tx
      .select()
      .from(orderCycles)
      .where(and(eq(orderCycles.tenantId, tenantId), eq(orderCycles.deliveryDate, deliveryDate)))
      .limit(1);
    return rows[0] ?? null;
  }

  async closeCycle(tenantId: string, deliveryDate: string, userId: string | null): Promise<OrderCycleRow> {
    return this.db.transaction(async (tx) => {
      await lockDays(tx, tenantId, [deliveryDate, addDays(deliveryDate, 1)]);
      const existing = await this.findCycle(tenantId, deliveryDate, tx);
      if (existing) {
        return existing;
      }

      const { ctx, productsById } = await this.planContext.load(tenantId, tx);
      const nextDate = addDays(deliveryDate, 1);
      const openDay = isOpenDay(deliveryDate, ctx.calendar);

      const dayDemand = await this.demand.dayDemand(tenantId, deliveryDate, ctx, tx);
      const lines: DemandLine[] = [...dayDemand.lines];
      const reserved = await this.demand.currentReserved(tenantId, deliveryDate, tx);
      for (const product of ctx.products) {
        if (!product.prepDayBefore || !isProducedOn(product, deliveryDate, ctx).produced) {
          continue;
        }
        if (!(await this.productDayClosed(tenantId, product, deliveryDate, tx))) {
          continue;
        }
        const forecast = await this.demand.forecast(tenantId, deliveryDate, product, ctx, tx);
        for (const waveId of product.waveIds) {
          const present = lines.some((line) => line.productId === product.id && line.waveId === waveId);
          if (present) {
            continue;
          }
          lines.push({
            productId: product.id,
            waveId,
            reserved: reserved[product.id]?.[waveId] ?? 0,
            walkin: forecast[waveId] ?? 0,
            frozen: false,
          });
        }
      }

      const nextDemand = await this.demand.dayDemand(tenantId, nextDate, ctx, tx);
      const prepItems = openDay ? this.prepItems(ctx, productsById, nextDemand.lines, nextDate) : [];
      const extraLaborMinutes = prepItems.reduce((total, item) => {
        const product = productsById.get(item.productId);
        return total + (product ? (item.planned * product.prepLaborSeconds) / 60 : 0);
      }, 0);

      const plan = buildDayPlan(ctx, deliveryDate, lines, {
        capWalkin: true,
        applyFillUp: true,
        extraLaborMinutes,
      });

      const values: (typeof planItems.$inferInsert)[] = [];
      for (const item of plan.items) {
        if (item.frozen) {
          continue;
        }
        if (item.planned === 0 && item.reserved === 0) {
          continue;
        }
        values.push({
          tenantId,
          date: deliveryDate,
          productId: item.productId,
          waveId: item.waveId,
          reservedQty: item.reserved,
          walkinQty: item.walkin,
          safetyQty: item.safety,
          fillupQty: item.fillup,
          plannedQty: item.planned,
          cycleDeliveryDate: deliveryDate,
        });
      }
      for (const item of prepItems) {
        if (item.planned === 0 && item.reserved === 0) {
          continue;
        }
        values.push({
          tenantId,
          date: nextDate,
          productId: item.productId,
          waveId: item.waveId,
          reservedQty: item.reserved,
          walkinQty: item.walkin,
          safetyQty: item.safety,
          fillupQty: 0,
          plannedQty: item.planned,
          cycleDeliveryDate: deliveryDate,
        });
      }
      if (values.length > 0) {
        const existingRows = await tx
          .select({ date: planItems.date, productId: planItems.productId, waveId: planItems.waveId })
          .from(planItems)
          .where(
            and(
              eq(planItems.tenantId, tenantId),
              inArray(planItems.date, [deliveryDate, nextDate]),
            ),
          );
        const existingKeys = new Set(
          existingRows.map((row) => `${row.date}|${row.productId}|${row.waveId}`),
        );
        const conflicts: (typeof planItems.$inferInsert)[] = [];
        const fresh = values.filter((value) => {
          if (existingKeys.has(`${value.date}|${value.productId}|${value.waveId}`)) {
            conflicts.push(value);
            return false;
          }
          return true;
        });
        if (fresh.length > 0) {
          await tx.insert(planItems).values(fresh);
        }
        let reattributed = false;
        for (const conflict of conflicts) {
          if (conflict.date !== nextDate) {
            continue;
          }
          reattributed = true;
          await tx
            .update(planItems)
            .set({
              cycleDeliveryDate: deliveryDate,
              reservedQty: conflict.reservedQty ?? 0,
              walkinQty: conflict.walkinQty ?? 0,
              safetyQty: conflict.safetyQty ?? 0,
              fillupQty: conflict.fillupQty ?? 0,
              plannedQty: conflict.plannedQty ?? 0,
            })
            .where(
              and(
                eq(planItems.tenantId, tenantId),
                eq(planItems.date, conflict.date),
                eq(planItems.productId, conflict.productId),
                eq(planItems.waveId, conflict.waveId),
              ),
            );
        }
        if (reattributed) {
          const nextOrderRows = await tx
            .select()
            .from(purchaseOrders)
            .where(
              and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, nextDate)),
            )
            .limit(1);
          const nextOrder = nextOrderRows[0];
          if (!nextOrder || nextOrder.status === 'DRAFT') {
            await this.purchaseOrders.refreshProposal(tx, tenantId, nextDate);
          }
          // A sent order cannot be amended. The duplicate delivery of the prep
          // ingredients is the unavoidable consequence of sending D+1 before D;
          // the D proposal keeps the normative B9.2 quantities so the prep on D
          // is covered.
        }
      }

      const [cycle] = await tx
        .insert(orderCycles)
        .values({
          tenantId,
          deliveryDate,
          closedAt: this.clock.now(),
          closedByUserId: userId,
        })
        .returning();
      if (openDay) {
        await this.purchaseOrders.createProposal(tx, tenantId, deliveryDate);
      }
      return cycle;
    });
  }

  private prepItems(
    ctx: PlanContext,
    productsById: Map<string, ProductPlanDef>,
    lines: DemandLine[],
    productionDate: string,
  ): { productId: string; waveId: string; reserved: number; walkin: number; safety: number; planned: number }[] {
    const items: {
      productId: string;
      waveId: string;
      reserved: number;
      walkin: number;
      safety: number;
      planned: number;
    }[] = [];
    for (const line of lines) {
      const product = productsById.get(line.productId);
      if (!product || !product.prepDayBefore || line.frozen) {
        continue;
      }
      if (!isProducedOn(product, productionDate, ctx).produced) {
        continue;
      }
      const safety = product.isBasic
        ? Math.ceil((line.walkin * ctx.settings.walkinSafetyPermille) / 1000)
        : 0;
      items.push({
        productId: product.id,
        waveId: line.waveId,
        reserved: line.reserved,
        walkin: line.walkin,
        safety,
        planned: line.reserved + line.walkin + safety,
      });
    }
    return items;
  }

  async ensureDueCyclesClosed(tenantId: string): Promise<number> {
    const settingsRows = await this.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    const settingsRow = settingsRows[0];
    if (!settingsRow) {
      return 0;
    }
    const settings = this.tenantService.toOperationsSettings(settingsRow);
    const now = this.clock.business(settingsRow.timezone);
    let closed = 0;
    for (let offset = 0; offset <= 2; offset += 1) {
      const deliveryDate = addDays(now.date, offset);
      if (!isMomentReached(now, cycleCloseMoment(deliveryDate, settings))) {
        continue;
      }
      if (await this.isClosed(tenantId, deliveryDate)) {
        continue;
      }
      await this.closeCycle(tenantId, deliveryDate, null);
      closed += 1;
    }
    return closed;
  }
}
