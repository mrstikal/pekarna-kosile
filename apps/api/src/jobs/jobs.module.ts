import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { loadConfig } from '../config';
import { DemoModule } from '../demo/demo.module';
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
    DemoModule,
  ],
  providers: [JobsService, JobRunsService],
  exports: [JobsService, JobRunsService],
})
export class JobsModule {}
