import { Inject, Injectable } from '@nestjs/common';
import type { AdjustmentInput, MovementDto, MovementQuery, StockLevelDto, WriteOffInput } from '@bakery/contracts';
import { addDays, toInstant } from '@bakery/domain';
import { ingredients, stockMovements, users } from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, asc, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { ClockService } from '../common/clock.service';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';

type IngredientRow = typeof ingredients.$inferSelect;

@Injectable()
export class StockService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
  ) {}

  private async stockByIngredient(db: Db | Tx, tenantId: string): Promise<Map<string, number>> {
    const rows = await db
      .select({
        ingredientId: stockMovements.ingredientId,
        total: sql<string>`coalesce(sum(${stockMovements.quantity}), 0)`,
      })
      .from(stockMovements)
      .where(eq(stockMovements.tenantId, tenantId))
      .groupBy(stockMovements.ingredientId);
    return new Map(rows.map((row) => [row.ingredientId, Number(row.total)]));
  }

  private toLevel(row: IngredientRow, stock: number): StockLevelDto {
    return {
      ingredientId: row.id,
      code: row.code,
      name: row.name,
      unit: row.unit as 'g' | 'ml' | 'pcs',
      stock,
      safetyStock: row.safetyStock,
      belowSafety: row.isPurchased && stock < row.safetyStock,
      isPurchased: row.isPurchased,
    };
  }

  private async findIngredient(
    db: Db | Tx,
    tenantId: string,
    id: string,
    forUpdate = false,
  ): Promise<IngredientRow> {
    const query = db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, id)))
      .limit(1);
    const rows = forUpdate ? await query.for('update') : await query;
    if (!rows[0]) {
      throw AppError.notFound('Surovina');
    }
    return rows[0];
  }

  async list(tenantId: string): Promise<StockLevelDto[]> {
    const rows = await this.db
      .select()
      .from(ingredients)
      .where(eq(ingredients.tenantId, tenantId))
      .orderBy(asc(ingredients.code));
    const stock = await this.stockByIngredient(this.db, tenantId);
    return rows.map((row) => this.toLevel(row, stock.get(row.id) ?? 0));
  }

  async movements(tenantId: string, query: MovementQuery, timezone: string): Promise<MovementDto[]> {
    const today = this.clock.today(timezone);
    const from = query.from ?? addDays(today, -14);
    const to = query.to ?? today;
    const conditions = [
      eq(stockMovements.tenantId, tenantId),
      gte(stockMovements.at, toInstant(from, 0, timezone)),
      lt(stockMovements.at, toInstant(addDays(to, 1), 0, timezone)),
    ];
    if (query.ingredientId) {
      conditions.push(eq(stockMovements.ingredientId, query.ingredientId));
    }
    const rows = await this.db
      .select({
        movement: stockMovements,
        ingredientName: ingredients.name,
        unit: ingredients.unit,
        userDisplayName: users.displayName,
      })
      .from(stockMovements)
      .innerJoin(ingredients, eq(ingredients.id, stockMovements.ingredientId))
      .leftJoin(users, eq(users.id, stockMovements.userId))
      .where(and(...conditions))
      .orderBy(desc(stockMovements.at))
      .limit(500);
    return rows.map((row) => ({
      id: row.movement.id,
      at: row.movement.at.toISOString(),
      type: row.movement.type,
      quantity: row.movement.quantity,
      reference: row.movement.reference,
      note: row.movement.note,
      ingredientId: row.movement.ingredientId,
      ingredientName: row.ingredientName,
      unit: row.unit as 'g' | 'ml' | 'pcs',
      userDisplayName: row.userDisplayName ?? null,
    }));
  }

  async adjustment(tenantId: string, input: AdjustmentInput, userId: string | null): Promise<StockLevelDto> {
    return this.db.transaction(async (tx) => {
      const ingredient = await this.findIngredient(tx, tenantId, input.ingredientId, true);
      const stock = (await this.stockByIngredient(tx, tenantId)).get(ingredient.id) ?? 0;
      const delta = input.countedQty - stock;
      await tx.insert(stockMovements).values({
        tenantId,
        ingredientId: ingredient.id,
        at: this.clock.now(),
        type: 'ADJUSTMENT',
        quantity: delta,
        reference: '',
        note: input.note ?? '',
        userId,
      });
      return this.toLevel(ingredient, input.countedQty);
    });
  }

  async writeOff(tenantId: string, input: WriteOffInput, userId: string | null): Promise<StockLevelDto> {
    return this.db.transaction(async (tx) => {
      const ingredient = await this.findIngredient(tx, tenantId, input.ingredientId);
      const stock = (await this.stockByIngredient(tx, tenantId)).get(ingredient.id) ?? 0;
      await tx.insert(stockMovements).values({
        tenantId,
        ingredientId: ingredient.id,
        at: this.clock.now(),
        type: 'WRITE_OFF',
        quantity: -input.quantity,
        reference: '',
        note: input.note,
        userId,
      });
      return this.toLevel(ingredient, stock - input.quantity);
    });
  }
}
