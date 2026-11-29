import { Module } from '@nestjs/common';
import { CalendarController, PublicDaysController } from './calendar.controller';
import { CalendarService } from './calendar.service';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';

@Module({
  controllers: [OperationsController, CalendarController, PublicDaysController],
  providers: [OperationsService, CalendarService],
  exports: [OperationsService, CalendarService],
})
export class OperationsModule {}
