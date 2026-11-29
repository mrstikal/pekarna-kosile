import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, loadConfig } from '../config';
import { ClockService } from './clock.service';
import { RateLimitGuard } from './rate-limit.guard';

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: loadConfig }, ClockService, RateLimitGuard],
  exports: [APP_CONFIG, ClockService, RateLimitGuard],
})
export class CommonModule {}
