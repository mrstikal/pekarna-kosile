import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export interface DbHandle {
  db: NodePgDatabase<typeof schema>;
  pool: Pool;
}

export function createDb(url: string): DbHandle {
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  return { db, pool };
}

export type Db = NodePgDatabase<typeof schema>;

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
