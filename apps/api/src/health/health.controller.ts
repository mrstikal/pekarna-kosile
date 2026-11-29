import { Controller, Get, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Db } from '@bakery/db';
import { DB } from '../db/db.tokens';

@Controller('health')
export class HealthController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  async health(): Promise<{ status: string; db: string }> {
    await this.db.execute(sql`select 1`);
    return { status: 'ok', db: 'ok' };
  }
}
