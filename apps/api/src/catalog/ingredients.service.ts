import { Inject, Injectable } from '@nestjs/common';
import {
  IngredientDetailDto,
  IngredientDto,
  IngredientInput,
  IngredientPriceInput,
} from '@bakery/contracts';
import type { Db } from '@bakery/db';
import { ingredientPriceHistory, ingredients } from '@bakery/db';
import { and, desc, eq, lte } from 'drizzle-orm';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';

type IngredientRow = typeof ingredients.$inferSelect;

function pgConstraint(error: unknown): string | undefined {
  const holder = error as { cause?: { code?: unknown; constraint?: unknown }; code?: unknown; constraint?: unknown };
  if (holder.cause?.code === '23505' && typeof holder.cause.constraint === 'string') {
    return holder.cause.constraint;
  }
  if (holder.code === '23505' && typeof holder.constraint === 'string') {
    return holder.constraint;
  }
  return undefined;
}

function toDto(row: IngredientRow): IngredientDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    unit: row.unit as 'g' | 'ml' | 'pcs',
    packSize: row.packSize,
    packPriceHalers: row.packPriceHalers,
    unitPriceHalers: row.packPriceHalers / row.packSize,
    minOrderPacks: row.minOrderPacks,
    safetyStock: row.safetyStock,
    allergens: row.allergens,
    storage: row.storage as 'DRY' | 'CHILLED' | 'FROZEN',
    isPurchased: row.isPurchased,
    isActive: row.isActive,
  };
}

@Injectable()
export class IngredientsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private async findByCode(tenantId: string, code: string, excludeId?: string): Promise<IngredientRow | null> {
    const rows = await this.db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.code, code)))
      .limit(1);
    const row = rows[0];
    if (!row || row.id === excludeId) {
      return null;
    }
    return row;
  }

  private async requireIngredient(tenantId: string, id: string): Promise<IngredientRow> {
    const rows = await this.db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, id)))
      .limit(1);
    if (!rows[0]) {
      throw AppError.notFound('Surovina');
    }
    return rows[0];
  }

  async list(tenantId: string): Promise<IngredientDto[]> {
    const rows = await this.db.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));
    return rows.map(toDto).sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  }

  async detail(tenantId: string, id: string): Promise<IngredientDetailDto> {
    const row = await this.requireIngredient(tenantId, id);
    const history = await this.db
      .select()
      .from(ingredientPriceHistory)
      .where(and(eq(ingredientPriceHistory.tenantId, tenantId), eq(ingredientPriceHistory.ingredientId, id)))
      .orderBy(desc(ingredientPriceHistory.validFrom));
    return {
      ...toDto(row),
      history: history.map((entry) => ({ validFrom: entry.validFrom, packPriceHalers: entry.packPriceHalers })),
    };
  }

  async create(tenantId: string, input: IngredientInput, today: string): Promise<IngredientDto> {
    if (await this.findByCode(tenantId, input.code)) {
      throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
    }
    try {
      const [row] = await this.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(ingredients)
          .values({
            tenantId,
            code: input.code,
            name: input.name,
            unit: input.unit,
            packSize: input.packSize,
            packPriceHalers: input.packPriceHalers,
            minOrderPacks: input.minOrderPacks,
            safetyStock: input.safetyStock,
            allergens: input.allergens,
            storage: input.storage,
            isPurchased: input.isPurchased,
            isActive: input.isActive,
          })
          .returning();
        await tx.insert(ingredientPriceHistory).values({
          tenantId,
          ingredientId: created.id,
          validFrom: today,
          packPriceHalers: input.packPriceHalers,
        });
        return [created];
      });
      return toDto(row);
    } catch (error) {
      if (pgConstraint(error) === 'ingredients_tenant_code_uq') {
        throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
      }
      throw error;
    }
  }

  async update(tenantId: string, id: string, input: IngredientInput, today: string): Promise<IngredientDto> {
    const existing = await this.requireIngredient(tenantId, id);
    if (input.unit !== existing.unit) {
      throw AppError.validation([
        { path: 'unit', message: 'Jednotku suroviny nelze po vytvoření změnit.' },
      ]);
    }
    if (await this.findByCode(tenantId, input.code, id)) {
      throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
    }
    try {
      const [row] = await this.db.transaction(async (tx) => {
        const lockedRows = await tx
          .select()
          .from(ingredients)
          .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, id)))
          .limit(1)
          .for('update');
        const locked = lockedRows[0];
        if (!locked) {
          throw AppError.notFound('Surovina');
        }
        const priceChanged = input.packPriceHalers !== locked.packPriceHalers;
        const [updated] = await tx
          .update(ingredients)
          .set({
            code: input.code,
            name: input.name,
            packSize: input.packSize,
            packPriceHalers: input.packPriceHalers,
            minOrderPacks: input.minOrderPacks,
            safetyStock: input.safetyStock,
            allergens: input.allergens,
            storage: input.storage,
            isPurchased: input.isPurchased,
            isActive: input.isActive,
          })
          .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, id)))
          .returning();
        if (priceChanged) {
          await tx
            .insert(ingredientPriceHistory)
            .values({
              tenantId,
              ingredientId: id,
              validFrom: today,
              packPriceHalers: input.packPriceHalers,
            })
            .onConflictDoUpdate({
              target: [ingredientPriceHistory.ingredientId, ingredientPriceHistory.validFrom],
              set: { packPriceHalers: input.packPriceHalers },
            });
        }
        return [updated];
      });
      return toDto(row);
    } catch (error) {
      if (pgConstraint(error) === 'ingredients_tenant_code_uq') {
        throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
      }
      throw error;
    }
  }

  async addPrice(
    tenantId: string,
    id: string,
    input: IngredientPriceInput,
    today: string,
  ): Promise<IngredientDetailDto> {
    await this.requireIngredient(tenantId, id);
    if (input.validFrom > today) {
      throw AppError.validation([
        { path: 'validFrom', message: 'Datum platnosti nesmí být v budoucnosti.' },
      ]);
    }
    await this.db.transaction(async (tx) => {
      const lockedRows = await tx
        .select()
        .from(ingredients)
        .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, id)))
        .limit(1)
        .for('update');
      if (!lockedRows[0]) {
        throw AppError.notFound('Surovina');
      }
      await tx
        .insert(ingredientPriceHistory)
        .values({
          tenantId,
          ingredientId: id,
          validFrom: input.validFrom,
          packPriceHalers: input.packPriceHalers,
        })
        .onConflictDoUpdate({
          target: [ingredientPriceHistory.ingredientId, ingredientPriceHistory.validFrom],
          set: { packPriceHalers: input.packPriceHalers },
        });
      const current = await tx
        .select()
        .from(ingredientPriceHistory)
        .where(
          and(
            eq(ingredientPriceHistory.tenantId, tenantId),
            eq(ingredientPriceHistory.ingredientId, id),
            lte(ingredientPriceHistory.validFrom, today),
          ),
        )
        .orderBy(desc(ingredientPriceHistory.validFrom))
        .limit(1);
      if (current[0]) {
        await tx
          .update(ingredients)
          .set({ packPriceHalers: current[0].packPriceHalers })
          .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, id)));
      }
    });
    return this.detail(tenantId, id);
  }
}
