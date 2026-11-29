import { createDb, Db, DbHandle } from '@bakery/db';

let handle: DbHandle | null = null;

export function getTestDb(): Db {
  if (!handle) {
    handle = createDb(process.env.DATABASE_URL!);
  }
  return handle.db;
}

export async function closeTestDb(): Promise<void> {
  if (handle) {
    await handle.pool.end();
    handle = null;
  }
}
