import { z } from 'zod';
import { IdSchema } from './common';

export const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const OverheadCategorySchema = z.enum([
  'WAGES',
  'OWNER_WAGE',
  'ENERGY',
  'LEASING',
  'RENT',
  'OTHER',
]);

export type OverheadCategory = z.infer<typeof OverheadCategorySchema>;

export interface OverheadEntryDto {
  category: OverheadCategory;
  amountHalers: number;
}

export interface OverheadMonthDto {
  month: string;
  entries: OverheadEntryDto[];
}

export const OverheadInput = z.object({
  entries: z.array(
    z.object({
      category: OverheadCategorySchema,
      amountHalers: z.number().int().min(0),
    }),
  ),
});

export type OverheadInput = z.infer<typeof OverheadInput>;

export interface PricingRowDto {
  productId: string;
  code: string;
  name: string;
  priceHalers: number;
  vatPermille: number;
  materialHalers: number;
  laborHalers: number;
  operationalHalers: number;
  unsoldRate: number;
  costHalers: number;
  marginPermille: number;
  recommendedPriceHalers: number;
  belowTarget: boolean;
}

export interface PricingRatesDto {
  wageRate: number;
  operationalRate: number;
  wagePool: number;
  operationalPool: number;
  laborMinutes: number;
  ovenMinutes: number;
}

export interface PricingDto {
  ratesAvailable: boolean;
  message?: string;
  rateMonth: string | null;
  rates: PricingRatesDto | null;
  targetMarginPermille: number;
  products: PricingRowDto[];
}

export const PricingSimulationInput = z.object({
  ingredients: z.array(
    z.object({
      ingredientId: IdSchema,
      packPriceHalers: z.number().int().min(0),
    }),
  ),
});

export type PricingSimulationInput = z.infer<typeof PricingSimulationInput>;

export interface PricingSimulationRowDto {
  productId: string;
  code: string;
  name: string;
  current: PricingRowDto;
  simulated: PricingRowDto;
}

export interface PricingSimulationDto {
  products: PricingSimulationRowDto[];
}

export const ApplyPriceInput = z.object({
  priceHalers: z.number().int().min(1),
});

export type ApplyPriceInput = z.infer<typeof ApplyPriceInput>;
