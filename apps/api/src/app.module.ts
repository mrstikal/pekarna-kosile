import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { DbModule } from './db/db.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [CommonModule, DbModule, HealthModule],
})
export class AppModule {}
