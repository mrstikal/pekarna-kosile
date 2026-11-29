import { Inject, Injectable } from '@nestjs/common';
import { jobRuns } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq } from 'drizzle-orm';
import { DB } from '../db/db.tokens';

@Injectable()
export class JobRunsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async once(tenantId: string, key: string, fn: () => Promise<void>): Promise<boolean> {
    const inserted = await this.db
      .insert(jobRuns)
      .values({ tenantId, key })
      .onConflictDoNothing()
      .returning({ id: jobRuns.id });
    if (inserted.length === 0) {
      return false;
    }
    try {
      await fn();
    } catch (error) {
      await this.db
        .delete(jobRuns)
        .where(and(eq(jobRuns.tenantId, tenantId), eq(jobRuns.key, key)));
      throw error;
    }
    return true;
  }
}
