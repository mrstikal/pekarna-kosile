import 'reflect-metadata';
import { createDb, resetDatabase, runMigrations, truncateAll } from '@bakery/db';
import { toBusinessMoment } from '@bakery/domain';
import { importMasterData } from './import-master-data';

async function main(): Promise<void> {
  const command = process.argv[2];
  const now = process.env.CLOCK_FIXED_NOW ? new Date(process.env.CLOCK_FIXED_NOW) : new Date();
  const today = toBusinessMoment(now).date;

  if (command !== 'base' && command !== 'prepare-e2e') {
    console.error('Neznámý příkaz. Použijte base nebo prepare-e2e.');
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
