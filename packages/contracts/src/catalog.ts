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

export const ProductCategory = z.enum(['BREAD', 'ROLLS', 'SWEET', 'SEASONAL']);
const SeasonDay = z.string().regex(/^\d{2}-\d{2}$/);

export const ProductDefaultInput = z.object({
  weekday: z.number().int().min(1).max(6),
  waveId: IdSchema,
  quantity: z.number().int().min(0),
});

export type ProductDefaultInput = z.infer<typeof ProductDefaultInput>;

export const ProductInput = z
  .object({
    code: CodeSchema,
    name: z.string().min(1).max(200),
    category: ProductCategory,
    description: z.string().max(2000).optional(),
    weightG: z.number().int().min(1),
    priceHalers: z.number().int().min(1),
    vatPermille: z.union([z.literal(0), z.literal(120), z.literal(210)]),
    bakeProgramId: IdSchema,
    piecesPerUnit: z.number().int().min(1),
    laborSeconds: z.number().int().min(0),
    prepLaborSeconds: z.number().int().min(0),
    prepDayBefore: z.boolean(),
    isBasic: z.boolean(),
    fillUpAllowed: z.boolean(),
    onlineReservable: z.boolean(),
    seasonFrom: SeasonDay.nullable(),
    seasonTo: SeasonDay.nullable(),
    sortOrder: z.number().int(),
    isActive: z.boolean(),
    lines: z.array(RecipeLineInput).min(1),
    waveIds: z.array(IdSchema).min(1),
    defaults: z.array(ProductDefaultInput),
  })
  .refine((value) => (value.seasonFrom === null) === (value.seasonTo === null), {
    message: 'Sezóna musí mít vyplněný začátek i konec.',
    path: ['seasonFrom'],
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    for (const item of value.defaults) {
      const key = `${item.weekday}|${item.waveId}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Výchozí množství musí být pro každou kombinaci dne a vlny jen jedno.',
          path: ['defaults'],
        });
        return;
      }
      seen.add(key);
    }
  });

export type ProductInput = z.infer<typeof ProductInput>;

export interface ProductLineDto {
  componentType: 'INGREDIENT' | 'INTERMEDIATE';
  componentId: string;
  componentCode: string;
  componentName: string;
  unit: 'g' | 'ml' | 'pcs';
  quantity: number;
}

export interface ProductDto {
  id: string;
  code: string;
  name: string;
  category: 'BREAD' | 'ROLLS' | 'SWEET' | 'SEASONAL';
  description: string;
  weightG: number;
  priceHalers: number;
  vatPermille: number;
  bakeProgramId: string;
  piecesPerUnit: number;
  laborSeconds: number;
  prepLaborSeconds: number;
  prepDayBefore: boolean;
  isBasic: boolean;
  fillUpAllowed: boolean;
  onlineReservable: boolean;
  seasonFrom: string | null;
  seasonTo: string | null;
  sortOrder: number;
  isActive: boolean;
  lines: ProductLineDto[];
  waveIds: string[];
  defaults: ProductDefaultInput[];
  allergens: number[];
  materialCostHalers: number;
}

export interface PublicProductDto {
  id: string;
  code: string;
  name: string;
  category: 'BREAD' | 'ROLLS' | 'SWEET' | 'SEASONAL';
  description: string;
  weightG: number;
  priceHalers: number;
  allergens: number[];
  seasonFrom: string | null;
  seasonTo: string | null;
  prepDayBefore: boolean;
}

export interface AllergenDto {
  code: number;
  name: string;
}
