import { ingredients } from '@bakery/db';
import type { Tx } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';

export async function lockIngredients(tx: Tx, tenantId: string, ids: string[]): Promise<void> {
  const distinct = [...new Set(ids)].sort();
  if (distinct.length === 0) {
    return;
  }
  await tx
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(and(eq(ingredients.tenantId, tenantId), inArray(ingredients.id, distinct)))
    .orderBy(ingredients.id)
    .for('update');
}
