import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateReservationResultDto,
  MyReservationInput,
  ReservationDetailDto,
  ReservationDto,
  ReservationEventDto,
  ReservationListQuery,
  StaffReservationInput,
} from '@bakery/contracts';
import type { Channel, SlotDef } from '@bakery/domain';
import { addDays, assignLines, checkReservationRequest, normalizeSearch } from '@bakery/domain';
import {
  customers,
  pickupSlots,
  products,
  reservationEvents,
  reservationLines,
  reservations,
  tenantSettings,
  tenants,
  users,
} from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, asc, desc, eq, gte, inArray, like, lte, or } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { lockDays } from '../db/locks';
import { MailService } from '../mail/mail.service';
import { reservationConfirmed } from '../mail/templates';
import { AvailabilityService } from '../planning/availability.service';
import { CyclesService } from '../planning/cycles.service';
import {
  dtoFromRow,
  loadReservationLines,
  toReservationDto,
} from './reservation-mappers';
import type { CustomerRow, ReservationLineView, SlotRow } from './reservation-mappers';

function toSlotDef(row: SlotRow): SlotDef {
  return { id: row.id, startMinute: row.startMinute, endMinute: row.endMinute, sortOrder: row.sortOrder };
}

@Injectable()
export class ReservationsService {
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
    channel: 'ONLINE' | 'PHONE',
    actorUserId: string | null,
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

  async list(tenantId: string, query: ReservationListQuery): Promise<ReservationDto[]> {
    const conditions = [eq(reservations.tenantId, tenantId)];
    if (query.date) {
      conditions.push(eq(reservations.date, query.date));
    }
    if (query.from) {
      conditions.push(gte(reservations.date, query.from));
    }
    if (query.to) {
      conditions.push(lte(reservations.date, query.to));
    }
    if (query.slotId) {
      conditions.push(eq(reservations.slotId, query.slotId));
    }
    if (query.status) {
      conditions.push(eq(reservations.status, query.status));
    }
    const q = query.q?.trim();
    if (q) {
      const normalized = normalizeSearch(q);
      const pattern = `%${normalized}%`;
      const numberMatch = /^\d+$/.test(q) ? Number(q) : null;
      const textCondition = like(customers.searchText, pattern);
      conditions.push(numberMatch === null ? textCondition : or(eq(reservations.number, numberMatch), textCondition)!);
    }
    const rows = await this.db
      .select({ reservation: reservations, customer: customers, slot: pickupSlots })
      .from(reservations)
      .innerJoin(customers, eq(customers.id, reservations.customerId))
      .innerJoin(pickupSlots, eq(pickupSlots.id, reservations.slotId))
      .where(and(...conditions))
      .orderBy(asc(reservations.date), asc(pickupSlots.startMinute), asc(reservations.number))
      .limit(500);
    const lines = await loadReservationLines(
      this.db,
      tenantId,
      rows.map((row) => row.reservation.id),
    );
    return rows.map((row) => dtoFromRow(row, lines.get(row.reservation.id) ?? []));
  }

  async get(tenantId: string, id: string): Promise<ReservationDetailDto> {
    const rows = await this.db
      .select({ reservation: reservations, customer: customers, slot: pickupSlots })
      .from(reservations)
      .innerJoin(customers, eq(customers.id, reservations.customerId))
      .innerJoin(pickupSlots, eq(pickupSlots.id, reservations.slotId))
      .where(and(eq(reservations.tenantId, tenantId), eq(reservations.id, id)))
      .limit(1);
    const row = rows[0];
    if (!row) {
      throw AppError.notFound('Rezervace');
    }
    const lines = await loadReservationLines(this.db, tenantId, [id]);
    const eventRows = await this.db
      .select({
        at: reservationEvents.at,
        type: reservationEvents.type,
        payload: reservationEvents.payload,
        userDisplayName: users.displayName,
      })
      .from(reservationEvents)
      .leftJoin(users, eq(users.id, reservationEvents.userId))
      .where(and(eq(reservationEvents.tenantId, tenantId), eq(reservationEvents.reservationId, id)))
      .orderBy(asc(reservationEvents.at));
    const events: ReservationEventDto[] = eventRows.map((event) => ({
      at: event.at.toISOString(),
      type: event.type,
      userDisplayName: event.userDisplayName ?? null,
      payload: event.payload,
    }));
    return { ...dtoFromRow(row, lines.get(id) ?? []), events };
  }

  async myList(tenantId: string, ctx: RequestContext): Promise<ReservationDto[]> {
    const customerId = ctx.user?.customerId ?? null;
    if (!customerId) {
      return [];
    }
    const today = this.clock.today(ctx.settings.timezone);
    const rows = await this.db
      .select({ reservation: reservations, customer: customers, slot: pickupSlots })
      .from(reservations)
      .innerJoin(customers, eq(customers.id, reservations.customerId))
      .innerJoin(pickupSlots, eq(pickupSlots.id, reservations.slotId))
      .where(
        and(
          eq(reservations.tenantId, tenantId),
          eq(reservations.customerId, customerId),
          gte(reservations.date, addDays(today, -60)),
        ),
      )
      .orderBy(desc(reservations.date), desc(reservations.number))
      .limit(500);
    const lines = await loadReservationLines(
      this.db,
      tenantId,
      rows.map((row) => row.reservation.id),
    );
    return rows.map((row) => dtoFromRow(row, lines.get(row.reservation.id) ?? []));
  }
}
