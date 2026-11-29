import { Global, Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { createDb } from '@bakery/db';
import type { DbHandle } from '@bakery/db';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import { DB, DB_HANDLE } from './db.tokens';

@Injectable()
export class DbShutdown implements OnApplicationShutdown {
  constructor(@Inject(DB_HANDLE) private readonly handle: DbHandle) {}

  async onApplicationShutdown(): Promise<void> {
    await this.handle.pool.end();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: DB_HANDLE,
      useFactory: (config: AppConfig) => createDb(config.DATABASE_URL),
      inject: [APP_CONFIG],
    },
    {
      provide: DB,
      useFactory: (handle: DbHandle) => handle.db,
      inject: [DB_HANDLE],
    },
    DbShutdown,
  ],
  exports: [DB],
})
export class DbModule {}
