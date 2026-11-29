import { z } from 'zod';
import { IdSchema, LocalDateSchema, MinuteSchema } from './common';
import type { DayInfoDto } from './meta';

export interface CycleInfoDto {
  deliveryDate: string;
  closedAt: string;
}

export interface PlanItemViewDto {
  productId: string;
  productCode: string;
  productName: string;
  waveId: string;
  waveName: string;
  state: 'OPEN' | 'CLOSED';
  reserved: number;
  walkin: number;
  safety: number;
  fillup: number;
  planned: number;
  hasOverride: boolean;
}

export interface PlanOvenUsageDto {
  waveId: string;
  resourceId: string;
  resourceName: string;
  usedMinutes: number;
  availableMinutes: number;
}

export interface PlanTaskDto {
  key: string;
  kind: 'MIX' | 'BAKE' | 'SHAPE' | 'PREP';
  resourceId: string | null;
  waveId: string | null;
  startMinute: number;
  endMinute: number;
  title: string;
  detail: string;
  checked: boolean;
}

export interface PlanWarningDto {
  code: string;
  message: string;
}

export interface PlanViewDto {
  date: string;
  day: DayInfoDto;
  normalCycle: CycleInfoDto | null;
  prepCycle: CycleInfoDto | null;
  walkinReleased: boolean;
  items: PlanItemViewDto[];
  ovenUsage: PlanOvenUsageDto[];
  labor: { usedMinutes: number; availableMinutes: number };
  tasks: PlanTaskDto[];
  warnings: PlanWarningDto[];
  canClose: boolean;
  orderId: string | null;
}

export const WalkinOverridesInput = z.object({
  items: z.array(
    z.object({
      productId: IdSchema,
      waveId: IdSchema,
      quantity: z.number().int().min(0).nullable(),
    }),
  ),
});

export type WalkinOverridesInput = z.infer<typeof WalkinOverridesInput>;

export const TaskCheckInput = z.object({
  taskKey: z.string().min(1).max(200),
  checked: z.boolean(),
});

export type TaskCheckInput = z.infer<typeof TaskCheckInput>;

export interface ClosureLineDto {
  productId: string;
  productCode: string;
  productName: string;
  planned: number;
  pickedUpReserved: number;
  noShowReserved: number;
  counterStock: number;
  leftoverQty: number;
  soldOutMinute: number | null;
}

export interface ClosureDto {
  date: string;
  submittedAt: string | null;
  submittedBy: string | null;
  lines: ClosureLineDto[];
}

export const ClosureInput = z.object({
  lines: z.array(
    z.object({
      productId: IdSchema,
      leftoverQty: z.number().int().min(0),
      soldOutMinute: MinuteSchema.nullable(),
    }),
  ),
});

export type ClosureInput = z.infer<typeof ClosureInput>;
