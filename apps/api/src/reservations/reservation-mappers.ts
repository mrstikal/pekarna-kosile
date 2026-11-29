import type { ReservationDto, ReservationLineDto } from '@bakery/contracts';
import { customers, pickupSlots, products, reservationLines, reservations } from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';

export type ReservationRow = typeof reservations.$inferSelect;
export type CustomerRow = typeof customers.$inferSelect;
export type SlotRow = typeof pickupSlots.$inferSelect;

export interface ReservationQueryRow {
  reservation: ReservationRow;
  customer: CustomerRow;
  slot: SlotRow;
}

export interface ReservationLineView {
  productId: string;
  productName: string;
  waveId: string;
  quantity: number;
  unitPriceHalers: number;
}

export async function loadReservationLines(
  db: Db | Tx,
  tenantId: string,
  reservationIds: string[],
): Promise<Map<string, ReservationLineDto[]>> {
  const map = new Map<string, ReservationLineDto[]>();
  if (reservationIds.length === 0) {
    return map;
  }
  const rows = await db
    .select({
      reservationId: reservationLines.reservationId,
      productId: reservationLines.productId,
      productName: products.name,
      waveId: reservationLines.waveId,
      quantity: reservationLines.quantity,
      unitPriceHalers: reservationLines.unitPriceHalers,
    })
    .from(reservationLines)
    .innerJoin(products, eq(products.id, reservationLines.productId))
    .where(and(eq(reservationLines.tenantId, tenantId), inArray(reservationLines.reservationId, reservationIds)));
  for (const row of rows) {
    const list = map.get(row.reservationId) ?? [];
    list.push({
      productId: row.productId,
      productName: row.productName,
      waveId: row.waveId,
      quantity: row.quantity,
      unitPriceHalers: row.unitPriceHalers,
      lineTotalHalers: row.quantity * row.unitPriceHalers,
    });
    map.set(row.reservationId, list);
  }
  return map;
}

export function toReservationDto(
  reservation: ReservationRow,
  customer: CustomerRow,
  slot: SlotRow,
  lines: ReservationLineView[],
): ReservationDto {
  return {
    id: reservation.id,
    number: reservation.number,
    date: reservation.date,
    slot: { id: slot.id, startMinute: slot.startMinute, endMinute: slot.endMinute },
    status: reservation.status,
    channel: reservation.channel,
    customer: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
    },
    lines: lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      waveId: line.waveId,
      quantity: line.quantity,
      unitPriceHalers: line.unitPriceHalers,
      lineTotalHalers: line.quantity * line.unitPriceHalers,
    })),
    totalHalers: reservation.totalHalers,
    note: reservation.note,
    createdAt: reservation.createdAt.toISOString(),
  };
}

export function dtoFromRow(row: ReservationQueryRow, lines: ReservationLineDto[]): ReservationDto {
  return {
    id: row.reservation.id,
    number: row.reservation.number,
    date: row.reservation.date,
    slot: { id: row.slot.id, startMinute: row.slot.startMinute, endMinute: row.slot.endMinute },
    status: row.reservation.status,
    channel: row.reservation.channel,
    customer: {
      id: row.customer.id,
      name: row.customer.name,
      phone: row.customer.phone,
      email: row.customer.email,
    },
    lines,
    totalHalers: row.reservation.totalHalers,
    note: row.reservation.note,
    createdAt: row.reservation.createdAt.toISOString(),
  };
}
