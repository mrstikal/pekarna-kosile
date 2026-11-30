import { z } from 'zod';
import { IdSchema, LocalDateSchema } from './common';

const Minute = z.number().int().min(0).max(1439);
const Permille = z.number().int().min(0).max(1000);
const DayCount = z.number().int().min(1).max(60);
const Limit = z.number().int().min(1).max(500);

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const SettingsInput = z.object({
  timezone: z
    .string()
    .min(1)
    .max(100)
    .refine(isValidTimeZone, { message: 'Neplatné časové pásmo.' }),
  openWeekdays: z.array(z.number().int().min(1).max(7)).min(1),
  openingMinute: Minute,
  closingMinute: Minute,
  planCutoffMinute: Minute,
  orderReminderMinute: Minute,
  orderDeadlineMinute: Minute,
  prepWindowStartMinute: Minute,
  prepWindowEndMinute: Minute,
  sameDayLeadMinutes: Minute,
  noShowGraceMinutes: Minute,
  noShowBlockThreshold: Limit,
  noShowWindowDays: z.number().int().min(1).max(365),
  horizonDays: DayCount,
  seasonalHorizonDays: DayCount,
  onlineMaxLineQty: Limit,
  onlineMaxTotalQty: Limit,
  walkinSafetyPermille: Permille,
  laborEfficiencyPermille: Permille,
  targetMarginPermille: z.number().int().min(0).max(999),
  supplierName: z.string().max(200),
  supplierEmail: z.string().max(200),
  contactPhone: z.string().max(50),
  address: z.string().max(300),
});

export type SettingsInput = z.infer<typeof SettingsInput>;

export interface SettingsDto {
  timezone: string;
  openWeekdays: number[];
  openingMinute: number;
  closingMinute: number;
  planCutoffMinute: number;
  orderReminderMinute: number;
  orderDeadlineMinute: number;
  prepWindowStartMinute: number;
  prepWindowEndMinute: number;
  sameDayLeadMinutes: number;
  noShowGraceMinutes: number;
  noShowBlockThreshold: number;
  noShowWindowDays: number;
  horizonDays: number;
  seasonalHorizonDays: number;
  onlineMaxLineQty: number;
  onlineMaxTotalQty: number;
  walkinSafetyPermille: number;
  laborEfficiencyPermille: number;
  targetMarginPermille: number;
  supplierName: string;
  supplierEmail: string;
  contactPhone: string;
  address: string;
}

export const ResourceInput = z.object({
  name: z.string().min(1).max(200),
  capacityUnits: z.number().int().min(0),
  cycleMinutes: z.number().int().min(0),
  efficiencyPermille: Permille,
  note: z.string().max(500),
});

export type ResourceInput = z.infer<typeof ResourceInput>;

export interface ResourceDto {
  id: string;
  code: string;
  name: string;
  kind: string;
  capacityUnits: number;
  cycleMinutes: number;
  efficiencyPermille: number;
  note: string;
  sortOrder: number;
}

export const BakeProgramInput = z.object({
  name: z.string().min(1).max(200),
  cycleMinutes: z.number().int().min(1),
});

export type BakeProgramInput = z.infer<typeof BakeProgramInput>;

export interface BakeProgramDto {
  id: string;
  code: string;
  name: string;
  resourceId: string;
  cycleMinutes: number;
  sortOrder: number;
}

export const WaveInput = z
  .object({
    name: z.string().min(1).max(200),
    startMinute: Minute,
    ovenStartMinute: Minute,
    readyMinute: Minute,
  })
  .refine((value) => value.startMinute <= value.ovenStartMinute && value.ovenStartMinute < value.readyMinute, {
    message: 'Časy vlny musí splňovat začátek ≤ sázení < hotovo.',
    path: ['ovenStartMinute'],
  });

export type WaveInput = z.infer<typeof WaveInput>;

export interface WaveDto {
  id: string;
  code: string;
  name: string;
  startMinute: number;
  ovenStartMinute: number;
  readyMinute: number;
  sortOrder: number;
}

export const SlotInput = z
  .object({
    id: IdSchema,
    startMinute: Minute,
    endMinute: Minute,
  })
  .refine((value) => value.startMinute < value.endMinute, {
    message: 'Výdejní okno musí končit po začátku.',
    path: ['endMinute'],
  });

export const SlotsInput = z
  .object({ slots: z.array(SlotInput) })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    for (const slot of value.slots) {
      if (seen.has(slot.id)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Každé výdejní okno může být v požadavku jen jednou.',
          path: ['slots'],
        });
        return;
      }
      seen.add(slot.id);
    }
  });

export type SlotsInput = z.infer<typeof SlotsInput>;

export interface SlotDto {
  id: string;
  startMinute: number;
  endMinute: number;
  sortOrder: number;
}

export const ShiftInput = z
  .object({
    weekday: z.number().int().min(1).max(7),
    startMinute: Minute,
    endMinute: Minute,
    bakers: z.number().int().min(1).max(10),
  })
  .refine((value) => value.startMinute < value.endMinute, {
    message: 'Směna musí končit po začátku.',
    path: ['endMinute'],
  });

export const ShiftsInput = z.object({ shifts: z.array(ShiftInput) });

export type ShiftsInput = z.infer<typeof ShiftsInput>;

export interface ShiftDto {
  id: string;
  weekday: number;
  startMinute: number;
  endMinute: number;
  bakers: number;
}

export const ExceptionInput = z.object({
  date: LocalDateSchema,
  isOpen: z.boolean(),
  note: z.string().max(300),
});

export type ExceptionInput = z.infer<typeof ExceptionInput>;

export interface ExceptionDto {
  id: string;
  date: string;
  isOpen: boolean;
  note: string;
}

export const CalendarQuery = z.object({
  from: LocalDateSchema,
  to: LocalDateSchema,
});

export type CalendarQuery = z.infer<typeof CalendarQuery>;

export interface OperationsDto {
  settings: SettingsDto;
  resources: ResourceDto[];
  bakePrograms: BakeProgramDto[];
  waves: WaveDto[];
  slots: SlotDto[];
  shifts: ShiftDto[];
  exceptions: ExceptionDto[];
}
