import { Module } from '@nestjs/common';
import { PlanningModule } from '../planning/planning.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { ConflictsController } from './conflicts.controller';
import { MaterializerService } from './materializer.service';
import { StandingOrdersController } from './standing-orders.controller';
import { StandingOrdersService } from './standing-orders.service';

@Module({
  imports: [PlanningModule, ReservationsModule],
  controllers: [StandingOrdersController, ConflictsController],
  providers: [StandingOrdersService, MaterializerService],
  exports: [StandingOrdersService, MaterializerService],
})
export class StandingOrdersModule {}
