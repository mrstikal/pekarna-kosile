import { Inject, Injectable } from '@nestjs/common';
import type { ReservationDto, ReservationLinesInput } from '@bakery/contracts';
import { addDays, assignLines, checkReservationRequest } from '@bakery/domain';
import { products, reservationEvents, reservationLines, reservations } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { lockDays } from '../db/locks';
import { MailService } from '../mail/mail.service';
import { reservationChanged } from '../mail/templates';
import { AvailabilityService } from '../planning/availability.service';
import { CyclesService } from '../planning/cycles.service';
import {
  excludeOwnLines,
  loadReservation,
  mailContext,
  noShowCount,
  rawLines,
  slotTimes,
} from './reservation-access';
import { toReservationDto } from './reservation-mappers';
import type { ReservationLineView } from './reservation-mappers';

@Injectable()
export class ReservationEditService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly availability: AvailabilityService,
    private readonly cycles: CyclesService,
    private readonly mail: MailService,
  ) {}

  async updateLines(ctx: RequestContext, id: string, input: ReservationLinesInput): Promise<ReservationDto> {
    const tenantId = ctx.tenant.id;
    await this.cycles.ensureDueCyclesClosed(tenantId);

    return this.db.transaction(async (tx) => {
      const loaded = await loadReservation(tx, tenantId, id);
      const status = loaded.reservation.status;
      if (status !== 'CONFIRMED' && status !== 'READY') {
        throw AppError.conflict('INVALID_TRANSITION', 'Tuto změnu stavu nelze provést.');
      }
      const date = loaded.reservation.date;
      await lockDays(tx, tenantId, [addDays(date, -1), date, addDays(date, 1)]);
      const availability = await this.availability.input(tenantId, date, tx);
      const own = await rawLines(tx, tenantId, id);
      const adjusted = excludeOwnLines(availability, own);

      const now = this.clock.business(ctx.settings.timezone);
      const noShows = await noShowCount(
        tx,
        tenantId,
        loaded.customer.id,
        adjusted.ctx.settings.noShowWindowDays,
        now.date,
      );
      const rules = checkReservationRequest({
        ctx: adjusted.ctx,
        channel: 'PHONE',
        now,
        date,
        slot: { id: loaded.slot.id, ...slotTimes(loaded.slot), sortOrder: loaded.slot.sortOrder },
        lines: input.lines,
        customer: { linked: true, noShowCount: noShows },
      });
      if (rules.violations.length > 0) {
        throw AppError.ruleViolation(rules.violations);
      }
      const assignment = assignLines(adjusted, input.lines, loaded.slot.startMinute);
      if (assignment.failed.length > 0) {
        throw AppError.notAvailable({ items: assignment.failed });
      }

      const productIds = [...new Set(assignment.assigned.map((line) => line.productId))];
      const productRows = await tx
        .select()
        .from(products)
        .where(and(eq(products.tenantId, tenantId), inArray(products.id, productIds)));
      const productById = new Map(productRows.map((row) => [row.id, row]));
      const lines: ReservationLineView[] = assignment.assigned.map((line) => ({
        productId: line.productId,
        productName: productById.get(line.productId)?.name ?? '',
        waveId: line.waveId,
        quantity: line.quantity,
        unitPriceHalers: productById.get(line.productId)?.priceHalers ?? 0,
      }));
      const totalHalers = lines.reduce((total, line) => total + line.quantity * line.unitPriceHalers, 0);

      await tx
        .delete(reservationLines)
        .where(and(eq(reservationLines.tenantId, tenantId), eq(reservationLines.reservationId, id)));
      await tx.insert(reservationLines).values(
        lines.map((line) => ({
          tenantId,
          reservationId: id,
          productId: line.productId,
          waveId: line.waveId,
          quantity: line.quantity,
          unitPriceHalers: line.unitPriceHalers,
        })),
      );
      const at = this.clock.now();
      const [updated] = await tx
        .update(reservations)
        .set({
          totalHalers,
          note: input.note ?? loaded.reservation.note,
          updatedAt: at,
        })
        .where(and(eq(reservations.tenantId, tenantId), eq(reservations.id, id)))
        .returning();
      await tx.insert(reservationEvents).values({
        tenantId,
        reservationId: id,
        at,
        userId: ctx.user?.id ?? null,
        type: 'UPDATED',
        payload: {
          lines: lines.map((line) => ({
            productId: line.productId,
            waveId: line.waveId,
            quantity: line.quantity,
          })),
        },
      });

      if (loaded.customer.email) {
        const context = await mailContext(tx, tenantId);
        const template = reservationChanged({
          number: updated.number,
          date: updated.date,
          slot: slotTimes(loaded.slot),
          lines: lines.map((line) => ({
            quantity: line.quantity,
            productName: line.productName,
            unitPriceHalers: line.unitPriceHalers,
          })),
          totalHalers,
          ...context,
        });
        await this.mail.send(
          {
            tenantId,
            to: loaded.customer.email,
            subject: template.subject,
            body: template.body,
            kind: 'reservationChanged',
            relatedId: id,
          },
          tx,
        );
      }

      return toReservationDto(updated, loaded.customer, loaded.slot, lines);
    });
  }
}
