import { z } from 'zod';
import { CodeSchema, IdSchema, LocalDateSchema } from './common';

export const IngredientUnit = z.enum(['g', 'ml', 'pcs']);
export const IngredientStorage = z.enum(['DRY', 'CHILLED', 'FROZEN']);

export const IngredientInput = z.object({
  code: CodeSchema,
  name: z.string().min(1).max(200),
  unit: IngredientUnit,
  packSize: z.number().int().min(1),
  packPriceHalers: z.number().int().min(0),
  minOrderPacks: z.number().int().min(1),
  safetyStock: z.number().int().min(0),
  allergens: z.array(z.number().int().min(1).max(14)),
  storage: IngredientStorage,
  isPurchased: z.boolean(),
  isActive: z.boolean(),
});

export type IngredientInput = z.infer<typeof IngredientInput>;

export interface IngredientDto {
  id: string;
  code: string;
  name: string;
  unit: 'g' | 'ml' | 'pcs';
  packSize: number;
  packPriceHalers: number;
  unitPriceHalers: number;
  minOrderPacks: number;
  safetyStock: number;
  allergens: number[];
  storage: 'DRY' | 'CHILLED' | 'FROZEN';
  isPurchased: boolean;
  isActive: boolean;
}

export interface IngredientPriceHistoryDto {
  validFrom: string;
  packPriceHalers: number;
}

export interface IngredientDetailDto extends IngredientDto {
  history: IngredientPriceHistoryDto[];
}

export const IngredientPriceInput = z.object({
  packPriceHalers: z.number().int().min(0),
  validFrom: LocalDateSchema,
});

export type IngredientPriceInput = z.infer<typeof IngredientPriceInput>;

export const RecipeLineInput = z.object({
  componentType: z.enum(['INGREDIENT', 'INTERMEDIATE']),
  componentId: IdSchema,
  quantity: z.number().int().min(1),
});

export type RecipeLineInput = z.infer<typeof RecipeLineInput>;

export const IntermediateKind = z.enum(['DOUGH', 'FILLING', 'TOPPING', 'STARTER']);

export const IntermediateInput = z.object({
  code: CodeSchema,
  name: z.string().min(1).max(200),
  kind: IntermediateKind,
  yieldG: z.number().int().min(1),
  mixerResourceId: IdSchema.nullable(),
  isActive: z.boolean(),
  lines: z.array(RecipeLineInput).min(1),
});

export type IntermediateInput = z.infer<typeof IntermediateInput>;

export interface IntermediateLineDto {
  componentType: 'INGREDIENT' | 'INTERMEDIATE';
  componentId: string;
  componentCode: string;
  componentName: string;
  unit: 'g' | 'ml' | 'pcs';
  quantity: number;
}

export interface IntermediateDto {
  id: string;
  code: string;
  name: string;
  kind: 'DOUGH' | 'FILLING' | 'TOPPING' | 'STARTER';
  yieldG: number;
  mixerResourceId: string | null;
  isActive: boolean;
  lines: IntermediateLineDto[];
}
