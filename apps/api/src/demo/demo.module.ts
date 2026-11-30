import { Module } from '@nestjs/common';
import { DemoController, DemoStatusController } from './demo.controller';
import { DemoService } from './demo.service';

@Module({
  controllers: [DemoController, DemoStatusController],
  providers: [DemoService],
  exports: [DemoService],
})
export class DemoModule {}
