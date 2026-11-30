import 'reflect-metadata';
import { runMigrations } from '@bakery/db';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL není nastavena.');
  }
  if (!/^postgres:\/\/[^:@/]+:[A-Za-z0-9]+@[^@/]+\/[^?]+(?:\?.*)?$/.test(url)) {
    throw new Error(
      'DATABASE_URL není platná URL. Heslo v POSTGRES_PASSWORD smí obsahovat jen písmena a číslice, protože se vkládá do připojovacího řetězce.',
    );
  }
  await runMigrations(url);
  console.log('Migrace dokončeny.');
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
