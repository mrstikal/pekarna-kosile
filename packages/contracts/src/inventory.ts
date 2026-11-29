import { z } from 'zod';
import { IdSchema, LocalDateSchema } from './common';

export interface StockLevelDto {
  ingredientId: string;
  code: string;
  name: string;
  unit: 'g' | 'ml' | 'pcs';
  stock: number;
  safetyStock: number;
  belowSafety: boolean;
  isPurchased: boolean;
}

export const MovementQuery = z.object({
  ingredientId: IdSchema.optional(),
  from: LocalDateSchema.optional(),
  to: LocalDateSchema.optional(),
});

export type MovementQuery = z.infer<typeof MovementQuery>;

export interface MovementDto {
  id: string;
  at: string;
  type: string;
  quantity: number;
  reference: string;
  note: string;
  ingredientId: string;
  ingredientName: string;
  unit: 'g' | 'ml' | 'pcs';
  userDisplayName: string | null;
}

export const AdjustmentInput = z.object({
  ingredientId: IdSchema,
  countedQty: z.number().int().min(0),
  note: z.string().max(300).optional(),
});

export type AdjustmentInput = z.infer<typeof AdjustmentInput>;

export const WriteOffInput = z.object({
  ingredientId: IdSchema,
  quantity: z.number().int().positive(),
  note: z.string().max(300),
});

export type WriteOffInput = z.infer<typeof WriteOffInput>;

export interface PurchaseOrderSummaryDto {
  id: string;
  deliveryDate: string;
  status: string;
  totalHalers: number;
  lineCount: number;
  sentAt: string | null;
  receivedAt: string | null;
}

export interface PurchaseOrderLineDto {
  id: string;
  ingredientId: string;
  code: string;
  name: string;
  unit: 'g' | 'ml' | 'pcs';
  needQty: number;
  projectedStock: number;
  safetyStock: number;
  packs: number;
  packSize: number;
  quantity: number;
  packPriceHalers: number;
  lineTotalHalers: number;
  receivedQty: number | null;
  explanation: string;
}

export interface PurchaseOrderDto extends PurchaseOrderSummaryDto {
  lines: PurchaseOrderLineDto[];
  emailText: string;
  supplierName: string;
  supplierEmail: string;
}

export const PurchaseOrderQuery = z.object({
  from: LocalDateSchema.optional(),
  to: LocalDateSchema.optional(),
});

export type PurchaseOrderQuery = z.infer<typeof PurchaseOrderQuery>;

export const OrderLinesInput = z.object({
  lines: z.array(
    z.object({
      lineId: IdSchema,
      packs: z.number().int().min(0),
    }),
  ),
});

export type OrderLinesInput = z.infer<typeof OrderLinesInput>;

export const ReceiveInput = z.object({
  lines: z
    .array(
      z.object({
        lineId: IdSchema,
        receivedQty: z.number().int().min(0).optional(),
      }),
    )
    .optional(),
});

export type ReceiveInput = z.infer<typeof ReceiveInput>;
