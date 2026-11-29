import { z } from 'zod';
import { IdSchema, LocalDateSchema } from './common';

export const StandingOrderLineInput = z.object({
  productId: IdSchema,
  quantity: z.number().int().min(1).max(2000),
});

export type StandingOrderLineInput = z.infer<typeof StandingOrderLineInput>;

export const StandingOrderInput = z.object({
  customerId: IdSchema,
  slotId: IdSchema,
  weekdays: z
    .array(z.number().int().min(1).max(6))
    .min(1)
    .refine((values) => new Set(values).size === values.length, {
      message: 'Dny v týdnu se nesmí opakovat.',
    }),
  validFrom: LocalDateSchema,
  validTo: LocalDateSchema.nullable(),
  note: z.string().max(300).optional(),
  isActive: z.boolean().optional(),
  lines: z
    .array(StandingOrderLineInput)
    .min(1)
    .max(30)
    .refine((lines) => new Set(lines.map((line) => line.productId)).size === lines.length, {
      message: 'Každý výrobek může být v objednávce jen jednou.',
    }),
});

export type StandingOrderInput = z.infer<typeof StandingOrderInput>;

export const ConflictQuery = z.object({
  resolved: z.enum(['true', 'false']).optional(),
});

export type ConflictQuery = z.infer<typeof ConflictQuery>;

export interface StandingOrderDto {
  id: string;
  customer: { id: string; name: string; phone: string };
  slot: { id: string; startMinute: number; endMinute: number };
  weekdays: number[];
  validFrom: string;
  validTo: string | null;
  note: string;
  isActive: boolean;
  lines: { productId: string; productName: string; quantity: number }[];
  createdAt: string;
}

export interface ConflictDto {
  id: string;
  standingOrderId: string;
  customerName: string;
  date: string;
  reason: 'PARTIAL' | 'FAILED';
  message: string;
  resolved: boolean;
  createdAt: string;
}
