import { Inject, Injectable } from '@nestjs/common';
import type { RecipeBook } from '@bakery/domain';
import { ingredients, intermediates, products, recipeLines } from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { eq } from 'drizzle-orm';
import { DB } from '../db/db.tokens';

@Injectable()
export class RecipeBookService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async load(tenantId: string, tx?: Tx): Promise<RecipeBook> {
    const db = tx ?? this.db;
    const ingredientRows = await db.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));
    const intermediateRows = await db.select().from(intermediates).where(eq(intermediates.tenantId, tenantId));
    const productRows = await db.select().from(products).where(eq(products.tenantId, tenantId));
    const lineRows = await db.select().from(recipeLines).where(eq(recipeLines.tenantId, tenantId));

    const book: RecipeBook = { ingredients: {}, intermediates: {}, products: {} };

    for (const row of ingredientRows) {
      book.ingredients[row.id] = {
        id: row.id,
        code: row.code,
        name: row.name,
        unit: row.unit as 'g' | 'ml' | 'pcs',
        packSize: row.packSize,
        packPriceHalers: row.packPriceHalers,
        allergens: row.allergens,
        isPurchased: row.isPurchased,
      };
    }

    for (const row of intermediateRows) {
      book.intermediates[row.id] = {
        id: row.id,
        code: row.code,
        name: row.name,
        kind: row.kind as 'DOUGH' | 'FILLING' | 'TOPPING' | 'STARTER',
        yieldG: row.yieldG,
        mixerResourceId: row.mixerResourceId,
        lines: [],
      };
    }

    for (const line of lineRows) {
      const component = {
        type: line.componentType as 'INGREDIENT' | 'INTERMEDIATE',
        id: (line.componentType === 'INGREDIENT' ? line.ingredientId : line.intermediateId) as string,
        quantity: line.quantity,
      };
      if (line.ownerType === 'INTERMEDIATE' && book.intermediates[line.ownerId]) {
        book.intermediates[line.ownerId].lines.push(component);
      }
    }

    for (const row of productRows) {
      book.products[row.id] = { id: row.id, lines: [] };
    }
    for (const line of lineRows) {
      if (line.ownerType === 'PRODUCT' && book.products[line.ownerId]) {
        book.products[line.ownerId].lines.push({
          type: line.componentType as 'INGREDIENT' | 'INTERMEDIATE',
          id: (line.componentType === 'INGREDIENT' ? line.ingredientId : line.intermediateId) as string,
          quantity: line.quantity,
        });
      }
    }

    return book;
  }
}
