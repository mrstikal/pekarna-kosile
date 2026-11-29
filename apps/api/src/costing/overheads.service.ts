import { Inject, Injectable } from '@nestjs/common';
import type { OverheadEntryDto, OverheadInput, OverheadMonthDto } from '@bakery/contracts';
import { overheadEntries } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, asc, eq } from 'drizzle-orm';
import { DB } from '../db/db.tokens';

const CATEGORIES: OverheadEntryDto['category'][] = [
  'WAGES',
  'OWNER_WAGE',
  'ENERGY',
  'LEASING',
  'RENT',
  'OTHER',
];

@Injectable()
export class OverheadsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async get(tenantId: string, month: string): Promise<OverheadMonthDto> {
    const rows = await this.db
      .select()
      .from(overheadEntries)
      .where(and(eq(overheadEntries.tenantId, tenantId), eq(overheadEntries.month, month)))
      .orderBy(asc(overheadEntries.category));
    const byCategory = new Map(
      rows.map((row) => [row.category as OverheadEntryDto['category'], row.amountHalers]),
    );
    return {
      month,
      entries: CATEGORIES.map((category) => ({
        category,
        amountHalers: byCategory.get(category) ?? 0,
      })),
    };
  }

  async save(tenantId: string, month: string, input: OverheadInput): Promise<OverheadMonthDto> {
    const provided = new Map(input.entries.map((entry) => [entry.category, entry.amountHalers]));
    await this.db.transaction(async (tx) => {
      for (const category of CATEGORIES) {
        const amountHalers = provided.get(category) ?? 0;
        await tx
          .insert(overheadEntries)
          .values({ tenantId, month, category, amountHalers })
          .onConflictDoUpdate({
            target: [overheadEntries.tenantId, overheadEntries.month, overheadEntries.category],
            set: { amountHalers },
          });
      }
    });
    return this.get(tenantId, month);
  }
}
