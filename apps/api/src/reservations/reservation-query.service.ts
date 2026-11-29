import { Inject, Injectable } from '@nestjs/common';
import type { ReservationDetailDto, ReservationDto, ReservationEventDto, ReservationListQuery } from '@bakery/contracts';
import { addDays, canCustomerCancel, cycleDeliveryDateFor, normalizeSearch } from '@bakery/domain';
import { customers, orderCycles, pickupSlots, products, reservationEvents, reservations, users } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, asc, desc, eq, gte, like, lte, or } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { dtoFromRow, loadReservationLines } from './reservation-mappers';

@Injectable()
export class ReservationQueryService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
  ) {}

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

    const productRows = await this.db
      .select({ id: products.id, prepDayBefore: products.prepDayBefore })
      .from(products)
      .where(eq(products.tenantId, tenantId));
    const prepByProduct = new Map(productRows.map((row) => [row.id, row.prepDayBefore]));
    const cycles = await this.db
      .select({ deliveryDate: orderCycles.deliveryDate })
      .from(orderCycles)
      .where(eq(orderCycles.tenantId, tenantId));
    const closedCycles = new Set(cycles.map((row) => row.deliveryDate));

    return rows.map((row) => {
      const reservationLines = lines.get(row.reservation.id) ?? [];
      const lineProductDays = reservationLines.map((line) => {
        const prepDayBefore = prepByProduct.get(line.productId);
        return {
          closed:
            prepDayBefore === undefined
              ? true
              : closedCycles.has(cycleDeliveryDateFor(row.reservation.date, prepDayBefore)),
        };
      });
      return {
        ...dtoFromRow(row, reservationLines),
        canCancel: canCustomerCancel({
          status: row.reservation.status,
          isOwnCustomer: true,
          lineProductDays,
        }),
      };
    });
  }
}
