import type { AvailabilityInput } from '@bakery/domain';
import { addDays } from '@bakery/domain';
import { customers, pickupSlots, reservationLines, reservations, tenantSettings, tenants } from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq, gte } from 'drizzle-orm';
import { AppError } from '../common/errors';
import type { CustomerRow, ReservationRow, SlotRow } from './reservation-mappers';

export interface LoadedReservation {
  reservation: ReservationRow;
  customer: CustomerRow;
  slot: SlotRow;
}

export interface RawLine {
  productId: string;
  waveId: string;
  quantity: number;
}

export interface MailContext {
  bakeryName: string;
  contactPhone: string;
}

export async function loadReservation(
  db: Db | Tx,
  tenantId: string,
  id: string,
  customerId?: string,
): Promise<LoadedReservation> {
  const conditions = [eq(reservations.tenantId, tenantId), eq(reservations.id, id)];
  if (customerId !== undefined) {
    conditions.push(eq(reservations.customerId, customerId));
  }
  const rows = await db
    .select({ reservation: reservations, customer: customers, slot: pickupSlots })
    .from(reservations)
    .innerJoin(customers, eq(customers.id, reservations.customerId))
    .innerJoin(pickupSlots, eq(pickupSlots.id, reservations.slotId))
    .where(and(...conditions))
    .limit(1);
  const row = rows[0];
  if (!row) {
    throw AppError.notFound('Rezervace');
  }
  return row;
}

export async function rawLines(db: Db | Tx, tenantId: string, reservationId: string): Promise<RawLine[]> {
  return db
    .select({
      productId: reservationLines.productId,
      waveId: reservationLines.waveId,
      quantity: reservationLines.quantity,
    })
    .from(reservationLines)
    .where(and(eq(reservationLines.tenantId, tenantId), eq(reservationLines.reservationId, reservationId)));
}

export function excludeOwnLines(input: AvailabilityInput, own: RawLine[]): AvailabilityInput {
  for (const line of own) {
    const reserved = input.currentReserved[line.productId];
    if (reserved && reserved[line.waveId] !== undefined) {
      reserved[line.waveId] = Math.max(0, reserved[line.waveId] - line.quantity);
    }
    const demand = input.day.lines.find(
      (candidate) => candidate.productId === line.productId && candidate.waveId === line.waveId,
    );
    if (demand && !demand.frozen) {
      demand.reserved = Math.max(0, demand.reserved - line.quantity);
    }
  }
  return input;
}

export async function mailContext(db: Db | Tx, tenantId: string): Promise<MailContext> {
  const tenantRows = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  const settingsRows = await db
    .select()
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenantId))
    .limit(1);
  return {
    bakeryName: tenantRows[0]?.name ?? '',
    contactPhone: settingsRows[0]?.contactPhone ?? '',
  };
}

export async function noShowCount(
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

export function slotTimes(slot: SlotRow): { startMinute: number; endMinute: number } {
  return { startMinute: slot.startMinute, endMinute: slot.endMinute };
}
