import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateReservationResultDto,
  MyReservationInput,
  StaffReservationInput,
} from '@bakery/contracts';
import type { Channel, SlotDef } from '@bakery/domain';
import { addDays, assignLines, checkReservationRequest } from '@bakery/domain';
import {
  customers,
  pickupSlots,
  products,
  reservationEvents,
  reservationLines,
  reservations,
  tenantSettings,
  tenants,
} from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq, gte, inArray } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { lockDays } from '../db/locks';
import { MailService } from '../mail/mail.service';
import { reservationConfirmed } from '../mail/templates';
import { AvailabilityService } from '../planning/availability.service';
import { CyclesService } from '../planning/cycles.service';
import { toReservationDto } from './reservation-mappers';
import type { CustomerRow, ReservationLineView, SlotRow } from './reservation-mappers';

function toSlotDef(row: SlotRow): SlotDef {
  return { id: row.id, startMinute: row.startMinute, endMinute: row.endMinute, sortOrder: row.sortOrder };
}

@Injectable()
export class ReservationCreateService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly availability: AvailabilityService,
    private readonly cycles: CyclesService,
    private readonly mail: MailService,
  ) {}

  private async findSlot(db: Db | Tx, tenantId: string, slotId: string): Promise<SlotRow | null> {
    const rows = await db
      .select()
      .from(pickupSlots)
      .where(and(eq(pickupSlots.tenantId, tenantId), eq(pickupSlots.id, slotId)))
      .limit(1);
    return rows[0] ?? null;
  }

  private async findCustomer(db: Db | Tx, tenantId: string, customerId: string): Promise<CustomerRow | null> {
    const rows = await db
      .select()
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId)))
      .limit(1);
    return rows[0] ?? null;
  }

  private async noShowCount(
    db: Db | Tx,
    tenantId: string,
    customerId: string,
    windowDays: number,
    today: string,
  ): Promise<number> {
    const rows = await db
      .select({ id: reservations.id })
      .from(reservations)
      .where(
        and(
          eq(reservations.tenantId, tenantId),
          eq(reservations.customerId, customerId),
          eq(reservations.status, 'NO_SHOW'),
          gte(reservations.date, addDays(today, -windowDays)),
        ),
      );
    return rows.length;
  }

  async create(
    ctx: RequestContext,
    input: MyReservationInput | StaffReservationInput,
    channel: 'ONLINE' | 'PHONE' | 'STANDING',
    actorUserId: string | null,
    options?: { standingOrderId?: string | null },
  ): Promise<CreateReservationResultDto> {
    const tenantId = ctx.tenant.id;
    await this.cycles.ensureDueCyclesClosed(tenantId);

    return this.db.transaction(async (tx) => {
      await lockDays(tx, tenantId, [addDays(input.date, -1), input.date, addDays(input.date, 1)]);
      const availability = await this.availability.input(tenantId, input.date, tx);
      const slot = await this.findSlot(tx, tenantId, input.slotId);
      if (!slot) {
        throw AppError.notFound('Výdejní okno');
      }

      let customer: CustomerRow | null = null;
      if (channel === 'ONLINE') {
        const customerId = ctx.user?.customerId ?? null;
        if (customerId) {
          customer = await this.findCustomer(tx, tenantId, customerId);
        }
      } else {
        const staffInput = input as StaffReservationInput;
        customer = await this.findCustomer(tx, tenantId, staffInput.customerId);
        if (!customer) {
          throw AppError.notFound('Zákazník');
        }
      }

      const now = this.clock.business(ctx.settings.timezone);
      const noShows = customer
        ? await this.noShowCount(tx, tenantId, customer.id, availability.ctx.settings.noShowWindowDays, now.date)
        : 0;
      const rules = checkReservationRequest({
        ctx: availability.ctx,
        channel: channel as Channel,
        now,
        date: input.date,
        slot: toSlotDef(slot),
        lines: input.lines,
        customer: { linked: customer !== null, noShowCount: noShows },
      });
      if (rules.violations.length > 0) {
        throw AppError.ruleViolation(rules.violations);
      }

      const assignment = assignLines(availability, input.lines, slot.startMinute);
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
      const at = this.clock.now();

      const [reservation] = await tx
        .insert(reservations)
        .values({
          tenantId,
          customerId: customer!.id,
          date: input.date,
          slotId: slot.id,
          channel,
          status: 'CONFIRMED',
          note: input.note ?? '',
          totalHalers,
          createdByUserId: actorUserId,
          standingOrderId: options?.standingOrderId ?? null,
          createdAt: at,
          updatedAt: at,
        })
        .returning();
      await tx.insert(reservationLines).values(
        lines.map((line) => ({
          tenantId,
          reservationId: reservation.id,
          productId: line.productId,
          waveId: line.waveId,
          quantity: line.quantity,
          unitPriceHalers: line.unitPriceHalers,
        })),
      );
      await tx.insert(reservationEvents).values({
        tenantId,
        reservationId: reservation.id,
        at,
        userId: actorUserId,
        type: 'CREATED',
        payload: {
          lines: lines.map((line) => ({
            productId: line.productId,
            waveId: line.waveId,
            quantity: line.quantity,
          })),
        },
      });

      if (customer!.email) {
        const tenantRows = await tx.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
        const settingsRows = await tx
          .select()
          .from(tenantSettings)
          .where(eq(tenantSettings.tenantId, tenantId))
          .limit(1);
        const template = reservationConfirmed({
          number: reservation.number,
          date: reservation.date,
          slot: { startMinute: slot.startMinute, endMinute: slot.endMinute },
          lines: lines.map((line) => ({
            quantity: line.quantity,
            productName: line.productName,
            unitPriceHalers: line.unitPriceHalers,
          })),
          totalHalers,
          bakeryName: tenantRows[0]?.name ?? '',
          contactPhone: settingsRows[0]?.contactPhone ?? '',
        });
        await this.mail.send(
          {
            tenantId,
            to: customer!.email,
            subject: template.subject,
            body: template.body,
            kind: 'reservationConfirmed',
            relatedId: reservation.id,
          },
          tx,
        );
      }

      return {
        ...toReservationDto(reservation, customer!, slot, lines),
        warnings: rules.warnings,
      };
    });
  }
}
