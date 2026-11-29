import { Inject, Injectable } from '@nestjs/common';
import type {
  DashboardAlertsDto,
  DashboardChannelWeekDto,
  DashboardDto,
  DashboardOrderDto,
  DashboardPricingDto,
  DashboardTomorrowDto,
} from '@bakery/contracts';
import { addDays, dayInfo, isMomentReached, nextOpenDay, orderReminderMoment, toInstant, weekday } from '@bakery/domain';
import {
  customerLinkRequests,
  pickupSlots,
  purchaseOrders,
  reservationLines,
  reservations,
  standingOrderConflicts,
} from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, gte, ne } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { StockService } from '../inventory/stock.service';
import { TenantService } from '../tenancy/tenant.service';
import { PricingService } from '../costing/pricing.service';
import { CyclesService } from '../planning/cycles.service';
import { PlanContextService } from '../planning/plan-context.service';
import { PlanPreviewService } from '../planning/plan-preview.service';

@Injectable()
export class DashboardService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly planContext: PlanContextService,
    private readonly planPreview: PlanPreviewService,
    private readonly cycles: CyclesService,
    private readonly pricing: PricingService,
    private readonly stock: StockService,
    private readonly tenantService: TenantService,
  ) {}

  private async todayBlock(ctx: RequestContext, today: string) {
    const slots = await this.db
      .select()
      .from(pickupSlots)
      .where(eq(pickupSlots.tenantId, ctx.tenant.id));
    const rows = await this.db
      .select({
        reservationId: reservations.id,
        slotId: reservations.slotId,
        status: reservations.status,
        quantity: reservationLines.quantity,
      })
      .from(reservations)
      .leftJoin(reservationLines, eq(reservationLines.reservationId, reservations.id))
      .where(
        and(
          eq(reservations.tenantId, ctx.tenant.id),
          eq(reservations.date, today),
          ne(reservations.status, 'CANCELLED'),
        ),
      );
    const bySlot = new Map<
      string,
      { ids: Set<string>; pickedUp: Set<string>; pieces: number }
    >();
    for (const row of rows) {
      const entry = bySlot.get(row.slotId) ?? { ids: new Set<string>(), pickedUp: new Set<string>(), pieces: 0 };
      entry.ids.add(row.reservationId);
      if (row.status === 'PICKED_UP') {
        entry.pickedUp.add(row.reservationId);
      }
      entry.pieces += row.quantity ?? 0;
      bySlot.set(row.slotId, entry);
    }
    const noShowRows = await this.db
      .select({ id: reservations.id })
      .from(reservations)
      .where(
        and(
          eq(reservations.tenantId, ctx.tenant.id),
          eq(reservations.date, today),
          eq(reservations.status, 'NO_SHOW'),
        ),
      );
    return {
      day: dayInfo(today, (await this.planContext.load(ctx.tenant.id)).ctx.calendar),
      slots: slots
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((slot) => ({
          slotId: slot.id,
          startMinute: slot.startMinute,
          endMinute: slot.endMinute,
          reservationCount: bySlot.get(slot.id)?.ids.size ?? 0,
          pickedUpCount: bySlot.get(slot.id)?.pickedUp.size ?? 0,
          pieces: bySlot.get(slot.id)?.pieces ?? 0,
        })),
      noShowCount: noShowRows.length,
    };
  }

  async dashboard(ctx: RequestContext): Promise<DashboardDto> {
    const tenantId = ctx.tenant.id;
    const timezone = ctx.settings.timezone;
    await this.cycles.ensureDueCyclesClosed(tenantId);
    const bundle = await this.planContext.load(tenantId);
    const today = this.clock.today(timezone);
    const now = this.clock.business(timezone);
    const settings = this.tenantService.toOperationsSettings(ctx.settings);

    const todayBlock = await this.todayBlock(ctx, today);

    const nextDate = nextOpenDay(today, bundle.ctx.calendar) ?? addDays(today, 1);
    const preview = await this.planPreview.preview(tenantId, nextDate);
    const tomorrow: DashboardTomorrowDto = {
      date: nextDate,
      cycleClosed: await this.cycles.isClosed(tenantId, nextDate),
      closeInstant: toInstant(addDays(nextDate, -1), settings.planCutoffMinute, timezone).toISOString(),
      ovenUsage: preview.ovenUsage.map((usage) => ({
        waveId: usage.waveId,
        waveName: bundle.ctx.waves.find((wave) => wave.id === usage.waveId)?.name ?? '',
        usedMinutes: usage.usedMinutes,
        availableMinutes: usage.availableMinutes,
      })),
      laborUsedPermille:
        preview.labor.availableMinutes > 0
          ? Math.round((preview.labor.usedMinutes / preview.labor.availableMinutes) * 1000)
          : 0,
      warningCount: preview.warnings.length,
    };

    let order: DashboardOrderDto | null = null;
    const orderRows = await this.db
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, nextDate)))
      .limit(1);
    if (orderRows[0]) {
      const deadline = toInstant(addDays(nextDate, -1), settings.orderDeadlineMinute, timezone);
      order = {
        id: orderRows[0].id,
        deliveryDate: orderRows[0].deliveryDate,
        status: orderRows[0].status,
        totalHalers: orderRows[0].totalHalers,
        deadlineInstant: deadline.toISOString(),
        minutesToDeadline: Math.max(0, Math.floor((deadline.getTime() - this.clock.now().getTime()) / 60000)),
      };
    }

    const lowStock = (await this.stock.list(tenantId))
      .filter((item) => item.belowSafety)
      .map((item) => ({
        ingredientId: item.ingredientId,
        code: item.code,
        name: item.name,
        stock: item.stock,
        safetyStock: item.safetyStock,
      }));

    const pricingDto = await this.pricing.pricing(ctx);
    const pricing: DashboardPricingDto = {
      belowTargetCount: pricingDto.products.filter((row) => row.belowTarget).length,
      top: pricingDto.products.slice(0, 5).map((row) => ({
        productId: row.productId,
        name: row.name,
        marginPermille: row.marginPermille,
        recommendedPriceHalers: row.recommendedPriceHalers,
      })),
    };

    const conflictRows = await this.db
      .select({ id: standingOrderConflicts.id })
      .from(standingOrderConflicts)
      .where(
        and(
          eq(standingOrderConflicts.tenantId, tenantId),
          eq(standingOrderConflicts.resolved, false),
        ),
      );
    const linkRows = await this.db
      .select({ id: customerLinkRequests.id })
      .from(customerLinkRequests)
      .where(
        and(
          eq(customerLinkRequests.tenantId, tenantId),
          eq(customerLinkRequests.status, 'PENDING'),
        ),
      );
    const draftRows = await this.db
      .select()
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.tenantId, tenantId),
          eq(purchaseOrders.status, 'DRAFT'),
          gte(purchaseOrders.deliveryDate, today),
        ),
      );
    const alerts: DashboardAlertsDto = {
      standingOrderConflicts: conflictRows.length,
      pendingLinkRequests: linkRows.length,
      draftOrdersPastReminder: draftRows.filter((row) =>
        isMomentReached(now, orderReminderMoment(row.deliveryDate, settings)),
      ).length,
    };

    const currentWeekStart = addDays(today, -(weekday(today) - 1));
    const weekStarts: string[] = [];
    for (let index = 11; index >= 0; index -= 1) {
      weekStarts.push(addDays(currentWeekStart, -7 * index));
    }
    const channelRows = await this.db
      .select({ date: reservations.date, channel: reservations.channel })
      .from(reservations)
      .where(
        and(
          eq(reservations.tenantId, tenantId),
          gte(reservations.date, weekStarts[0]),
          ne(reservations.status, 'CANCELLED'),
        ),
      );
    const channels: DashboardChannelWeekDto[] = weekStarts.map((weekStart) => ({
      weekStart,
      online: 0,
      phone: 0,
      standing: 0,
    }));
    const weekIndex = new Map(weekStarts.map((weekStart, index) => [weekStart, index]));
    for (const row of channelRows) {
      const start = addDays(row.date, -(weekday(row.date) - 1));
      const index = weekIndex.get(start);
      if (index === undefined) {
        continue;
      }
      if (row.channel === 'ONLINE') {
        channels[index].online += 1;
      } else if (row.channel === 'PHONE') {
        channels[index].phone += 1;
      } else if (row.channel === 'STANDING') {
        channels[index].standing += 1;
      }
    }

    return { today: todayBlock, tomorrow, order, lowStock, pricing, alerts, channels };
  }
}
