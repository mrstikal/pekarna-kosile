import { z } from 'zod';
import { IdSchema, LocalDateSchema } from './common';
import type { DayInfoDto } from './meta';

export const AvailabilityQuery = z.object({
  date: LocalDateSchema,
});

export type AvailabilityQuery = z.infer<typeof AvailabilityQuery>;

export const ReservationLineInput = z.object({
  productId: IdSchema,
  quantity: z.number().int().min(1).max(2000),
});

export type ReservationLineInput = z.infer<typeof ReservationLineInput>;

export const MyReservationInput = z.object({
  date: LocalDateSchema,
  slotId: IdSchema,
  lines: z.array(ReservationLineInput).min(1).max(30),
  note: z.string().max(300).optional(),
});

export type MyReservationInput = z.infer<typeof MyReservationInput>;

export const StaffReservationInput = MyReservationInput.extend({
  customerId: IdSchema,
});

export type StaffReservationInput = z.infer<typeof StaffReservationInput>;

export const ReservationStatusSchema = z.enum(['CONFIRMED', 'READY', 'PICKED_UP', 'NO_SHOW', 'CANCELLED']);

export const ReservationListQuery = z.object({
  date: LocalDateSchema.optional(),
  from: LocalDateSchema.optional(),
  to: LocalDateSchema.optional(),
  slotId: IdSchema.optional(),
  status: ReservationStatusSchema.optional(),
  q: z.string().max(100).optional(),
});

export type ReservationListQuery = z.infer<typeof ReservationListQuery>;

export const ReservationLinesInput = z.object({
  lines: z.array(ReservationLineInput).min(1).max(30),
  note: z.string().max(300).optional(),
});

export type ReservationLinesInput = z.infer<typeof ReservationLinesInput>;

export const ReservationStatusInput = z.object({
  status: z.enum(['READY', 'PICKED_UP', 'CANCELLED']),
});

export type ReservationStatusInput = z.infer<typeof ReservationStatusInput>;

export interface AvailabilitySlotDto {
  slotId: string;
  available: number;
}

export interface AvailabilityProductDto {
  productId: string;
  code: string;
  name: string;
  category: 'BREAD' | 'ROLLS' | 'SWEET' | 'SEASONAL';
  weightG: number;
  priceHalers: number;
  sortOrder: number;
  state: 'OPEN' | 'CLOSED';
  unavailableReason: string | null;
  slots: AvailabilitySlotDto[];
}

export interface AvailabilityDto {
  date: string;
  day: DayInfoDto;
  cycleClosed: boolean;
  products: AvailabilityProductDto[];
}

export interface ReservationLineDto {
  productId: string;
  productName: string;
  waveId: string;
  quantity: number;
  unitPriceHalers: number;
  lineTotalHalers: number;
}

export interface ReservationDto {
  id: string;
  number: number;
  date: string;
  slot: { id: string; startMinute: number; endMinute: number };
  status: string;
  channel: string;
  customer: { id: string; name: string; phone: string; email: string | null };
  lines: ReservationLineDto[];
  totalHalers: number;
  note: string;
  createdAt: string;
  canCancel?: boolean;
}

export interface ReservationEventDto {
  at: string;
  type: string;
  userDisplayName: string | null;
  payload: Record<string, unknown>;
}

export interface ReservationDetailDto extends ReservationDto {
  events: ReservationEventDto[];
}

export interface CreateReservationResultDto extends ReservationDto {
  warnings: string[];
}
