import { Module } from '@nestjs/common';
import { PlanningModule } from '../planning/planning.module';
import { AvailabilityController } from './availability.controller';
import { MyReservationsController } from './my-reservations.controller';
import { PublicAvailabilityController } from './public-availability.controller';
import { ReservationAvailabilityService } from './reservation-availability.service';
import { ReservationCreateService } from './reservation-create.service';
import { ReservationEditService } from './reservation-edit.service';
import { ReservationQueryService } from './reservation-query.service';
import { ReservationStatusService } from './reservation-status.service';
import { ReservationsService } from './reservations.service';
import { StaffReservationsController } from './staff-reservations.controller';

@Module({
  imports: [PlanningModule],
  controllers: [
    AvailabilityController,
    PublicAvailabilityController,
    MyReservationsController,
    StaffReservationsController,
  ],
  providers: [
    ReservationsService,
    ReservationAvailabilityService,
    ReservationCreateService,
    ReservationEditService,
    ReservationStatusService,
    ReservationQueryService,
  ],
  exports: [ReservationsService, ReservationAvailabilityService],
})
export class ReservationsModule {}
