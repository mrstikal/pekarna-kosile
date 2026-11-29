import { sql } from 'drizzle-orm';
import { createDb, Db } from './client';
import { runMigrations } from './migrate';

export async function resetDatabase(url: string): Promise<void> {
  const { db, pool } = createDb(url);
  try {
    await db.execute(
      sql`DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;`,
    );
  } finally {
    await pool.end();
  }
  await runMigrations(url);
}

export async function truncateAll(db: Db): Promise<void> {
  const result = await db.execute(
    sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`,
  );
  const names = (result.rows as { table_name: string }[]).map((row) => row.table_name);
  if (names.length === 0) {
    return;
  }
  const list = names.map((name) => `"public"."${name}"`).join(', ');
  await db.execute(sql.raw(`truncate table ${list} restart identity cascade`));
}
