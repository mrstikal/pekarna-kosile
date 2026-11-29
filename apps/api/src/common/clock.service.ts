import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';

@Injectable()
export class ClockService {
  private override: Date | null = null;
  private readonly fixedNow: Date | null;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.fixedNow = config.CLOCK_FIXED_NOW ? new Date(config.CLOCK_FIXED_NOW) : null;
  }

  now(): Date {
    return this.override ?? this.fixedNow ?? new Date();
  }

  setOverride(date: Date | null): void {
    this.override = date;
  }
}
