import { planItems, reservationLines, reservations, stockMovements } from '@bakery/db';
import type { Db } from '@bakery/db';
import { eq, sql } from 'drizzle-orm';

export interface DemoFingerprint {
  reservations: number;
  reservationLines: number;
  stockMovements: number;
  planItems: number;
  totalHalers: number;
  stockQuantity: number;
  plannedQuantity: number;
}

async function countRows(db: Db, table: typeof reservations | typeof reservationLines | typeof stockMovements | typeof planItems): Promise<number> {
  const rows = await db.select({ count: sql<string>`count(*)` }).from(table);
  return Number(rows[0]?.count ?? 0);
}

export async function fingerprint(db: Db, tenantId: string): Promise<DemoFingerprint> {
  const totals = await db
    .select({ totalHalers: sql<string>`coalesce(sum(${reservations.totalHalers}), 0)` })
    .from(reservations)
    .where(eq(reservations.tenantId, tenantId));
  const stock = await db
    .select({ quantity: sql<string>`coalesce(sum(${stockMovements.quantity}), 0)` })
    .from(stockMovements)
    .where(eq(stockMovements.tenantId, tenantId));
  const planned = await db
    .select({ quantity: sql<string>`coalesce(sum(${planItems.plannedQty}), 0)` })
    .from(planItems)
    .where(eq(planItems.tenantId, tenantId));
  return {
    reservations: await countRows(db, reservations),
    reservationLines: await countRows(db, reservationLines),
    stockMovements: await countRows(db, stockMovements),
    planItems: await countRows(db, planItems),
    totalHalers: Number(totals[0]?.totalHalers ?? 0),
    stockQuantity: Number(stock[0]?.quantity ?? 0),
    plannedQuantity: Number(planned[0]?.quantity ?? 0),
  };
}
