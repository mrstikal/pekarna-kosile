import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, loadConfig } from '../config';
import { ClockService } from './clock.service';

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: loadConfig }, ClockService],
  exports: [APP_CONFIG, ClockService],
})
export class CommonModule {}
