import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext, Type } from '@nestjs/common';
import { createDb, resetDatabase, runMigrations, tenants, truncateAll } from '@bakery/db';
import { toBusinessMoment } from '@bakery/domain';
import { sql } from 'drizzle-orm';
import { importMasterData } from './import-master-data';
import { simulateDemo } from './simulation/simulate-demo';

async function createAppContext(): Promise<INestApplicationContext> {
  process.env.JOBS_ENABLED = 'false';
  const { AppModule } = require('../app.module') as { AppModule: Type<unknown> };
  return NestFactory.createApplicationContext(AppModule, { logger: false });
}

async function runDemo(url: string, reset: boolean): Promise<void> {
  const now = process.env.CLOCK_FIXED_NOW ? new Date(process.env.CLOCK_FIXED_NOW) : new Date();
  process.env.DATABASE_URL = url;
  if (reset) {
    await resetDatabase(url);
  } else {
    await runMigrations(url);
  }
  const app = await createAppContext();
  try {
    const result = await simulateDemo(app, now, { checks: true });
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
    await runDemo(url, false);
    return;
  }

  if (command === 'demo-e2e') {
    const url = process.env.DATABASE_URL_E2E;
    if (!url) {
      console.error('DATABASE_URL_E2E není nastavena.');
      process.exit(1);
    }
    await runDemo(url, true);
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
      const rows = await db.select({ count: sql<string>`count(*)` }).from(tenants);
      if (Number(rows[0]?.count ?? 0) > 0) {
        console.log('Databáze už obsahuje data, demo se nespouští.');
        return;
      }
      await truncateAll(db);
    } finally {
      await pool.end();
    }
    await runDemo(url, false);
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
