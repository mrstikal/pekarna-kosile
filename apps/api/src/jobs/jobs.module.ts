import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { loadConfig } from '../config';
import { InventoryModule } from '../inventory/inventory.module';
import { PlanningModule } from '../planning/planning.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { StandingOrdersModule } from '../standing-orders/standing-orders.module';
import { JobRunsService } from './job-runs.service';
import { JobsService } from './jobs.service';

@Module({
  imports: [
    ...(loadConfig().JOBS_ENABLED ? [ScheduleModule.forRoot()] : []),
    PlanningModule,
    ReservationsModule,
    InventoryModule,
    StandingOrdersModule,
  ],
  providers: [JobsService, JobRunsService],
  exports: [JobsService, JobRunsService],
})
export class JobsModule {}
