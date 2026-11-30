import { Inject, Injectable } from '@nestjs/common';
import type { PlanContext } from '@bakery/domain';
import { addDays, assignLines, checkReservationRequest, isOpenDay, weekday as weekdayOf } from '@bakery/domain';
import {
  customers,
  pickupSlots,
  reservations,
  standingOrderConflicts,
  standingOrderLines,
  standingOrders,
  tenants,
} from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, asc, eq } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { AvailabilityService } from '../planning/availability.service';
import { PlanContextService } from '../planning/plan-context.service';
import { ReservationsService } from '../reservations/reservations.service';

interface LineFailure {
  name: string;
  reason: string;
}

function pgConstraint(error: unknown): string | undefined {
  const holder = error as { cause?: { code?: unknown; constraint?: unknown }; code?: unknown; constraint?: unknown };
  if (holder.cause?.code === '23505' && typeof holder.cause.constraint === 'string') {
    return holder.cause.constraint;
  }
  if (holder.code === '23505' && typeof holder.constraint === 'string') {
    return holder.constraint;
  }
  return undefined;
}

@Injectable()
export class MaterializerService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly planContext: PlanContextService,
    private readonly availability: AvailabilityService,
    private readonly reservations: ReservationsService,
  ) {}

  async materializeAll(tenantId: string): Promise<number> {
    const rows = await this.db
      .select({ id: standingOrders.id })
      .from(standingOrders)
      .where(and(eq(standingOrders.tenantId, tenantId), eq(standingOrders.isActive, true)))
      .orderBy(asc(standingOrders.createdAt), asc(standingOrders.id));
    let created = 0;
    for (const row of rows) {
      created += await this.materializeOne(tenantId, row.id);
    }
    return created;
  }

  async materializeOne(tenantId: string, standingOrderId: string): Promise<number> {
    const orderRows = await this.db
      .select()
      .from(standingOrders)
      .where(and(eq(standingOrders.tenantId, tenantId), eq(standingOrders.id, standingOrderId)))
      .limit(1);
    const order = orderRows[0];
    if (!order || !order.isActive) {
      return 0;
    }
    const lineRows = await this.db
      .select()
      .from(standingOrderLines)
      .where(
        and(eq(standingOrderLines.tenantId, tenantId), eq(standingOrderLines.standingOrderId, standingOrderId)),
      )
      .orderBy(asc(standingOrderLines.productId));
    if (lineRows.length === 0) {
      return 0;
    }
    const slotRows = await this.db
      .select()
      .from(pickupSlots)
      .where(and(eq(pickupSlots.tenantId, tenantId), eq(pickupSlots.id, order.slotId)))
      .limit(1);
    const slot = slotRows[0];
    if (!slot) {
      return 0;
    }
    const customerRows = await this.db
      .select()
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.id, order.customerId)))
      .limit(1);
    const customer = customerRows[0];
    if (!customer) {
      return 0;
    }

    const bundle = await this.planContext.load(tenantId);
    const ctx = bundle.ctx;
    const requests: RequestContext = {
      tenant: (await this.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1))[0]!,
      settings: bundle.settingsRow,
      user: null,
    };
    const now = this.clock.business(bundle.settingsRow.timezone);

    let created = 0;
    for (let offset = 1; offset <= ctx.settings.horizonDays; offset += 1) {
      const date = addDays(now.date, offset);
      if (!order.weekdays.includes(weekdayOf(date))) {
        continue;
      }
      if (date < order.validFrom) {
        continue;
      }
      if (order.validTo && date > order.validTo) {
        continue;
      }
      if (!isOpenDay(date, ctx.calendar)) {
        continue;
      }
      if (await this.hasReservation(tenantId, standingOrderId, date)) {
        continue;
      }
      if (await this.hasConflict(tenantId, standingOrderId, date)) {
        continue;
      }
      created += await this.materializeDate(
        requests,
        tenantId,
        standingOrderId,
        order,
        date,
        slot,
        lineRows,
        ctx,
        now,
      );
    }
    return created;
  }

  private async hasReservation(tenantId: string, standingOrderId: string, date: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: reservations.id })
      .from(reservations)
      .where(
        and(
          eq(reservations.tenantId, tenantId),
          eq(reservations.standingOrderId, standingOrderId),
          eq(reservations.date, date),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  private async hasConflict(tenantId: string, standingOrderId: string, date: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: standingOrderConflicts.id })
      .from(standingOrderConflicts)
      .where(
        and(
          eq(standingOrderConflicts.tenantId, tenantId),
          eq(standingOrderConflicts.standingOrderId, standingOrderId),
          eq(standingOrderConflicts.date, date),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  private async materializeDate(
    requests: RequestContext,
    tenantId: string,
    standingOrderId: string,
    order: typeof standingOrders.$inferSelect,
    date: string,
    slot: typeof pickupSlots.$inferSelect,
    lines: (typeof standingOrderLines.$inferSelect)[],
    ctx: PlanContext,
    now: { date: string; minute: number },
  ): Promise<number> {
    const availability = await this.availability.input(tenantId, date);
    const slotDef = { id: slot.id, startMinute: slot.startMinute, endMinute: slot.endMinute, sortOrder: slot.sortOrder };
    let passing: { productId: string; quantity: number }[] = [];
    const failures: LineFailure[] = [];

    for (const line of lines) {
      const product = ctx.products.find((item) => item.id === line.productId);
      const name = product?.name ?? line.productId;
      const rules = checkReservationRequest({
        ctx,
        channel: 'STANDING',
        now,
        date,
        slot: slotDef,
        lines: [{ productId: line.productId, quantity: line.quantity }],
        customer: { linked: true, noShowCount: 0 },
      });
      if (rules.violations.length > 0) {
        failures.push({ name, reason: rules.violations.map((violation) => violation.message).join(' ') });
        continue;
      }
      const assignment = assignLines(
        availability,
        [{ productId: line.productId, quantity: line.quantity }],
        slot.startMinute,
      );
      if (assignment.failed.length > 0) {
        failures.push({ name, reason: 'není k dispozici dostatečné množství' });
        continue;
      }
      passing.push({ productId: line.productId, quantity: line.quantity });
    }

    let created = 0;
    if (passing.length > 1) {
      const joint = assignLines(availability, passing, slot.startMinute);
      if (joint.failed.length > 0) {
        for (const failed of joint.failed) {
          const product = ctx.products.find((item) => item.id === failed.productId);
          failures.push({
            name: product?.name ?? failed.productId,
            reason: 'není k dispozici dostatečné množství',
          });
        }
        const accepted = new Set(joint.assigned.map((line) => line.productId));
        passing = passing.filter((line) => accepted.has(line.productId));
      }
    }
    if (passing.length > 0) {
      try {
        await this.reservations.create(
          requests,
          { customerId: order.customerId, date, slotId: slot.id, lines: passing, note: order.note },
          'STANDING',
          null,
          { standingOrderId },
        );
        created = 1;
      } catch (error) {
        if (pgConstraint(error) === 'reservations_standing_date_uq') {
          return 0;
        }
        const reason =
          error instanceof AppError ? error.appMessage : 'rezervaci se nepodařilo vytvořit';
        for (const line of passing) {
          const product = ctx.products.find((item) => item.id === line.productId);
          failures.push({ name: product?.name ?? line.productId, reason });
        }
        passing.length = 0;
      }
    }

    if (failures.length > 0) {
      const reason = passing.length > 0 ? 'PARTIAL' : 'FAILED';
      const message = `Pro ${date} se nepodařilo zařadit: ${failures
        .map((failure) => `${failure.name} (${failure.reason})`)
        .join(', ')}.`;
      await this.db
        .insert(standingOrderConflicts)
        .values({
          tenantId,
          standingOrderId,
          date,
          reason,
          message,
        })
        .onConflictDoNothing({
          target: [standingOrderConflicts.standingOrderId, standingOrderConflicts.date],
        });
    }
    return created;
  }
}
