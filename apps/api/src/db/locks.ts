import { sql } from 'drizzle-orm';
import type { Tx } from '@bakery/db';

export async function lockDays(tx: Tx, tenantId: string, dates: string[]): Promise<void> {
  const distinct = [...new Set(dates)].sort();
  for (const date of distinct) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenantId + ':' + date}, 0))`);
  }
}
