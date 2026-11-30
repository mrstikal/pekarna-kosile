import { Inject, Injectable } from '@nestjs/common';
import { addDays, explodeProduct, roundHalfUp, toInstant } from '@bakery/domain';
import { consumptionPostings, ingredients, orderCycles, planItems, stockMovements, tenantSettings } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, lte } from 'drizzle-orm';
import { RecipeBookService } from '../catalog/recipe-book.service';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { lockIngredients } from './stock-locks';

@Injectable()
export class ConsumptionService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly recipeBook: RecipeBookService,
  ) {}

  async postConsumption(tenantId: string, deliveryDate: string): Promise<boolean> {
    const settingsRows = await this.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    const settings = settingsRows[0];
    if (!settings) {
      return false;
    }
    if (this.clock.now().getTime() < toInstant(deliveryDate, settings.closingMinute, settings.timezone).getTime()) {
      return false;
    }
    return this.db.transaction(async (tx) => {
      const cycles = await tx
        .select({ id: orderCycles.id })
        .from(orderCycles)
        .where(and(eq(orderCycles.tenantId, tenantId), eq(orderCycles.deliveryDate, deliveryDate)))
        .limit(1);
      if (!cycles[0]) {
        return false;
      }
      const postings = await tx
        .select({ date: consumptionPostings.cycleDeliveryDate })
        .from(consumptionPostings)
        .where(
          and(
            eq(consumptionPostings.tenantId, tenantId),
            eq(consumptionPostings.cycleDeliveryDate, deliveryDate),
          ),
        )
        .limit(1);
      if (postings[0]) {
        return false;
      }

      const items = await tx
        .select()
        .from(planItems)
        .where(
          and(eq(planItems.tenantId, tenantId), eq(planItems.cycleDeliveryDate, deliveryDate)),
        );
      const book = await this.recipeBook.load(tenantId, tx);
      const ingredientRows = await tx.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));
      const byId = new Map(ingredientRows.map((row) => [row.id, row]));
      const totals: Record<string, number> = {};
      for (const item of items) {
        const explosion = explodeProduct(book, item.productId, item.plannedQty);
        for (const [ingredientId, quantity] of Object.entries(explosion)) {
          totals[ingredientId] = (totals[ingredientId] ?? 0) + quantity;
        }
      }

      const at = this.clock.now();
      const values: (typeof stockMovements.$inferInsert)[] = [];
      for (const [ingredientId, total] of Object.entries(totals)) {
        const ingredient = byId.get(ingredientId);
        if (!ingredient || !ingredient.isPurchased) {
          continue;
        }
        const rounded = roundHalfUp(total);
        if (rounded === 0) {
          continue;
        }
        values.push({
          tenantId,
          ingredientId,
          at,
          type: 'CONSUMPTION',
          quantity: -rounded,
          reference: `cycle:${deliveryDate}`,
          note: '',
          userId: null,
        });
      }
      if (values.length > 0) {
        await lockIngredients(
          tx,
          tenantId,
          values.map((value) => value.ingredientId),
        );
        await tx.insert(stockMovements).values(values);
      }
      await tx.insert(consumptionPostings).values({ tenantId, cycleDeliveryDate: deliveryDate });
      return true;
    });
  }

  async postDue(tenantId: string): Promise<number> {
    const settingsRows = await this.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    const settings = settingsRows[0];
    if (!settings) {
      return 0;
    }
    const today = this.clock.today(settings.timezone);
    const cycles = await this.db
      .select({ deliveryDate: orderCycles.deliveryDate })
      .from(orderCycles)
      .where(and(eq(orderCycles.tenantId, tenantId), lte(orderCycles.deliveryDate, today)));
    let posted = 0;
    for (const cycle of cycles) {
      if (await this.postConsumption(tenantId, cycle.deliveryDate)) {
        posted += 1;
      }
    }
    return posted;
  }
}
