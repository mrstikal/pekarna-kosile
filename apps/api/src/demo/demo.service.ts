import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ClockService } from '../common/clock.service';
import { simulateDemo } from '../seed/simulation/simulate-demo';

export interface DemoStatus {
  running: boolean;
  lastFinishedAt: string | null;
  lastError: string | null;
  resetId: string | null;
}

@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);
  private running = false;
  private lastFinishedAt: Date | null = null;
  private lastError: string | null = null;
  private currentResetId: string | null = null;

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly clock: ClockService,
  ) {}

  status(): DemoStatus {
    return {
      running: this.running,
      lastFinishedAt: this.lastFinishedAt ? this.lastFinishedAt.toISOString() : null,
      lastError: this.lastError,
      resetId: this.currentResetId,
    };
  }

  startReset(): string {
    if (this.running) {
      return this.currentResetId ?? '';
    }
    const resetId = randomUUID();
    this.currentResetId = resetId;
    this.running = true;
    this.lastError = null;
    const resolver = {
      get: (token: unknown) =>
        this.moduleRef.get(token as string | symbol | Function, { strict: false }),
    };
    void simulateDemo(resolver as unknown as Parameters<typeof simulateDemo>[0], this.clock.now(), {
      checks: 'lenient',
    })
      .then((result) => {
        this.lastFinishedAt = new Date();
        const warnings = result.checks.filter((check) => !check.ok);
        this.logger.log(
          warnings.length > 0
            ? `Demo reset dokončen s varováním: ${warnings.map((check) => `${check.check} ${check.detail ?? ''}`).join('; ')}`
            : 'Demo reset dokončen.',
        );
      })
      .catch((error: unknown) => {
        this.lastError = 'Obnova demo dat selhala.';
        this.logger.error(
          `Demo reset selhal: ${error instanceof Error ? error.message : String(error)}`,
        );
      })
      .finally(() => {
        this.running = false;
      });
    return resetId;
  }
}
