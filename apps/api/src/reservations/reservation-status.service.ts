import { Inject, Injectable } from '@nestjs/common';
import type { ReservationDto, ReservationStatusInput } from '@bakery/contracts';
import { canCustomerCancel, cycleDeliveryDateFor, toInstant } from '@bakery/domain';
import { orderCycles, pickupSlots, products, reservationEvents, reservations, tenantSettings } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { MailService } from '../mail/mail.service';
import { reservationCancelled } from '../mail/templates';
import { CyclesService } from '../planning/cycles.service';
import { loadReservation, mailContext, rawLines, slotTimes } from './reservation-access';
import { loadReservationLines, toReservationDto } from './reservation-mappers';

@Injectable()
export class ReservationStatusService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly mail: MailService,
    private readonly cycles: CyclesService,
  ) {}

  private assertTransition(from: string, to: string, date: string, today: string): void {
    const allowed =
      (to === 'READY' && from === 'CONFIRMED') ||
      (to === 'PICKED_UP' && (from === 'CONFIRMED' || from === 'READY' || (from === 'NO_SHOW' && date === today))) ||
      (to === 'CANCELLED' && (from === 'CONFIRMED' || from === 'READY'));
    if (!allowed) {
      throw AppError.conflict('INVALID_TRANSITION', 'Tuto změnu stavu nelze provést.');
    }
  }

  async changeStatus(ctx: RequestContext, id: string, input: ReservationStatusInput): Promise<ReservationDto> {
    const tenantId = ctx.tenant.id;
    return this.db.transaction(async (tx) => {
      const loaded = await loadReservation(tx, tenantId, id);
      const from = loaded.reservation.status;
      const target = input.status;
      const today = this.clock.today(ctx.settings.timezone);
      this.assertTransition(from, target, loaded.reservation.date, today);

      const now = this.clock.now();
      const [updated] = await tx
        .update(reservations)
        .set({
          status: target,
          updatedAt: now,
          ...(target === 'PICKED_UP' ? { pickedUpAt: now } : {}),
          ...(target === 'CANCELLED' ? { cancelledAt: now } : {}),
        })
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            eq(reservations.id, id),
            eq(reservations.status, from),
          ),
        )
        .returning();
      if (!updated) {
        throw AppError.conflict('INVALID_TRANSITION', 'Tuto změnu stavu nelze provést.');
      }
      await tx.insert(reservationEvents).values({
        tenantId,
        reservationId: id,
        at: now,
        userId: ctx.user?.id ?? null,
        type: target,
        payload: { from, to: target },
      });

      const lines = await loadReservationLines(tx, tenantId, [id]);
      const lineViews = lines.get(id) ?? [];

      if (target === 'CANCELLED' && loaded.customer.email) {
        const context = await mailContext(tx, tenantId);
        const template = reservationCancelled({
          number: updated.number,
          date: updated.date,
          slot: slotTimes(loaded.slot),
          lines: lineViews.map((line) => ({
            quantity: line.quantity,
            productName: line.productName,
            unitPriceHalers: line.unitPriceHalers,
          })),
          totalHalers: updated.totalHalers,
          ...context,
        });
        await this.mail.send(
          {
            tenantId,
            to: loaded.customer.email,
            subject: template.subject,
            body: template.body,
            kind: 'reservationCancelled',
            relatedId: id,
          },
          tx,
        );
      }

      return toReservationDto(updated, loaded.customer, loaded.slot, lineViews);
    });
  }

  async cancelByCustomer(ctx: RequestContext, id: string): Promise<ReservationDto> {
    const tenantId = ctx.tenant.id;
    const customerId = ctx.user?.customerId ?? null;
    if (!customerId) {
      throw AppError.notFound('Rezervace');
    }
    await this.cycles.ensureDueCyclesClosed(tenantId);

    return this.db.transaction(async (tx) => {
      const loaded = await loadReservation(tx, tenantId, id, customerId);
      const own = await rawLines(tx, tenantId, id);
      const productRows = own.length
        ? await tx
            .select({ id: products.id, prepDayBefore: products.prepDayBefore })
            .from(products)
            .where(and(eq(products.tenantId, tenantId), inArray(products.id, own.map((line) => line.productId))))
        : [];
      const prepByProduct = new Map(productRows.map((row) => [row.id, row.prepDayBefore]));
      const cycles = await tx
        .select({ deliveryDate: orderCycles.deliveryDate })
        .from(orderCycles)
        .where(eq(orderCycles.tenantId, tenantId));
      const closedCycles = new Set(cycles.map((row) => row.deliveryDate));

      const allowed = canCustomerCancel({
        status: loaded.reservation.status,
        isOwnCustomer: true,
        lineProductDays: own.map((line) => {
          const prepDayBefore = prepByProduct.get(line.productId);
          return {
            closed:
              prepDayBefore === undefined
                ? true
                : closedCycles.has(cycleDeliveryDateFor(loaded.reservation.date, prepDayBefore)),
          };
        }),
      });
      if (!allowed) {
        throw AppError.ruleViolation([
          {
            code: 'CANCEL_TOO_LATE',
            message: 'Rezervaci už nelze zrušit online. Zavolejte nám prosím.',
          },
        ]);
      }

      const now = this.clock.now();
      const [updated] = await tx
        .update(reservations)
        .set({ status: 'CANCELLED', cancelledAt: now, updatedAt: now })
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            eq(reservations.id, id),
            eq(reservations.status, 'CONFIRMED'),
          ),
        )
        .returning();
      if (!updated) {
        throw AppError.conflict('INVALID_TRANSITION', 'Tuto změnu stavu nelze provést.');
      }
      await tx.insert(reservationEvents).values({
        tenantId,
        reservationId: id,
        at: now,
        userId: ctx.user?.id ?? null,
        type: 'CANCELLED',
        payload: { from: loaded.reservation.status, to: 'CANCELLED' },
      });

      if (loaded.customer.email) {
        const context = await mailContext(tx, tenantId);
        const template = reservationCancelled({
          number: updated.number,
          date: updated.date,
          slot: slotTimes(loaded.slot),
          lines: [],
          totalHalers: updated.totalHalers,
          ...context,
        });
        await this.mail.send(
          {
            tenantId,
            to: loaded.customer.email,
            subject: template.subject,
            body: template.body,
            kind: 'reservationCancelled',
            relatedId: id,
          },
          tx,
        );
      }

      const lines = await loadReservationLines(tx, tenantId, [id]);
      return {
        ...toReservationDto(updated, loaded.customer, loaded.slot, lines.get(id) ?? []),
        canCancel: false,
      };
    });
  }

  async markNoShows(tenantId: string): Promise<number> {
    const settingsRows = await this.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    const settings = settingsRows[0];
    if (!settings) {
      return 0;
    }
    const slotRows = await this.db.select().from(pickupSlots).where(eq(pickupSlots.tenantId, tenantId));
    const slots = new Map(slotRows.map((row) => [row.id, row]));
    const candidates = await this.db
      .select()
      .from(reservations)
      .where(and(eq(reservations.tenantId, tenantId), inArray(reservations.status, ['CONFIRMED', 'READY'])));
    const now = this.clock.now().getTime();
    const due = candidates.filter((reservation) => {
      const slot = slots.get(reservation.slotId);
      if (!slot) {
        return false;
      }
      return (
        toInstant(reservation.date, slot.endMinute + settings.noShowGraceMinutes, settings.timezone).getTime() <= now
      );
    });
    if (due.length === 0) {
      return 0;
    }

    const timestamp = this.clock.now();
    return this.db.transaction(async (tx) => {
      const locked = await tx
        .select({ id: reservations.id, status: reservations.status })
        .from(reservations)
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            inArray(reservations.status, ['CONFIRMED', 'READY']),
            inArray(
              reservations.id,
              due.map((reservation) => reservation.id),
            ),
          ),
        )
        .orderBy(reservations.id)
        .for('update');
      if (locked.length === 0) {
        return 0;
      }
      const lockedById = new Map(locked.map((reservation) => [reservation.id, reservation]));
      const marked = await tx
        .update(reservations)
        .set({ status: 'NO_SHOW', updatedAt: timestamp })
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            inArray(
              reservations.id,
              locked.map((reservation) => reservation.id),
            ),
          ),
        )
        .returning({ id: reservations.id });
      await tx.insert(reservationEvents).values(
        marked.map((reservation) => ({
          tenantId,
          reservationId: reservation.id,
          at: timestamp,
          userId: null,
          type: 'NO_SHOW',
          payload: { from: lockedById.get(reservation.id)?.status ?? 'CONFIRMED', to: 'NO_SHOW' },
        })),
      );
      return marked.length;
    });
  }
}
