import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext, Type } from '@nestjs/common';
import { createDb, demoResets, resetDatabase, runMigrations, tenants, truncateAll } from '@bakery/db';
import { toBusinessMoment } from '@bakery/domain';
import { desc, sql } from 'drizzle-orm';
import { importMasterData } from './import-master-data';
import { simulateDemo } from './simulation/simulate-demo';

async function createAppContext(): Promise<INestApplicationContext> {
  process.env.JOBS_ENABLED = 'false';
  const { AppModule } = require('../app.module') as { AppModule: Type<unknown> };
  return NestFactory.createApplicationContext(AppModule, { logger: false });
}

async function runDemo(url: string, reset: boolean, mode: 'strict' | 'lenient'): Promise<void> {
  const now = process.env.CLOCK_FIXED_NOW ? new Date(process.env.CLOCK_FIXED_NOW) : new Date();
  process.env.DATABASE_URL = url;
  if (reset) {
    await resetDatabase(url);
  } else {
    await runMigrations(url);
  }
  const app = await createAppContext();
  try {
    const result = await simulateDemo(app, now, { checks: mode });
    console.log(JSON.stringify(result.fingerprint));
  } finally {
    await app.close();
  }
}

async function main(): Promise<void> {
  const command = process.argv[2];
  const now = process.env.CLOCK_FIXED_NOW ? new Date(process.env.CLOCK_FIXED_NOW) : new Date();
  const today = toBusinessMoment(now).date;

  if (command === 'demo') {
    const url = process.env.DATABASE_URL;
    if (!url) {
      console.error('DATABASE_URL není nastavena.');
      process.exit(1);
    }
    await runDemo(url, false, 'strict');
    return;
  }

  if (command === 'demo-e2e') {
    const url = process.env.DATABASE_URL_E2E;
    if (!url) {
      console.error('DATABASE_URL_E2E není nastavena.');
      process.exit(1);
    }
    await runDemo(url, true, 'strict');
    return;
  }

  if (command === 'demo-if-empty') {
    const url = process.env.DATABASE_URL;
    if (!url) {
      console.error('DATABASE_URL není nastavena.');
      process.exit(1);
    }
    const { db, pool } = createDb(url);
    try {
      await runMigrations(url);
      const tenantsCount = await db.select({ count: sql<string>`count(*)` }).from(tenants);
      const tenantRows = Number(tenantsCount[0]?.count ?? 0);
      const latest = await db
        .select({ finishedAt: demoResets.finishedAt })
        .from(demoResets)
        .orderBy(desc(demoResets.startedAt))
        .limit(1);
      const interrupted = latest.length > 0 && latest[0].finishedAt === null;
      if (tenantRows > 0 && !interrupted) {
        console.log('Data už existují, seed se nespouští.');
        return;
      }
      if (tenantRows > 0) {
        console.log('Nalezena nedokončená data, demo se vytváří znovu.');
      }
    } finally {
      await pool.end();
    }
    // The first start of a deployed stack must not crash-loop on a statistical deviation.
    await runDemo(url, false, 'lenient');
    return;
  }

  if (command !== 'base' && command !== 'prepare-e2e') {
    console.error(
      'Neznámý příkaz. Použijte base, prepare-e2e, demo, demo-e2e nebo demo-if-empty.',
    );
    process.exit(1);
  }

  const url = command === 'base' ? process.env.DATABASE_URL : process.env.DATABASE_URL_E2E;
  if (!url) {
    console.error(command === 'base' ? 'DATABASE_URL není nastavena.' : 'DATABASE_URL_E2E není nastavena.');
    process.exit(1);
  }

  if (command === 'base') {
    await runMigrations(url);
  } else {
    await resetDatabase(url);
  }

  const { db, pool } = createDb(url);
  try {
    if (command === 'base') {
      await truncateAll(db);
    }
    const result = await importMasterData(db, { slug: 'kosile', today, now, stockAt: now });
    console.log(JSON.stringify(result.summary));
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
