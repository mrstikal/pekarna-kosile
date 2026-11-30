import { Controller, Get, HttpCode, Inject, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import { AppError } from '../common/errors';
import { TenantGuard } from '../tenancy/tenant.guard';
import { DemoService } from './demo.service';
import type { DemoStatus } from './demo.service';

@Controller('t/:slug/demo')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class DemoController {
  constructor(
    private readonly demo: DemoService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post('reset')
  @HttpCode(202)
  reset(): { resetId: string } {
    if (!this.config.DEMO_MODE) {
      throw AppError.notFound('Demo');
    }
    return { resetId: this.demo.startReset() };
  }
}

@Controller('t/:slug/demo')
@UseGuards(TenantGuard)
export class DemoStatusController {
  constructor(
    private readonly demo: DemoService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('reset-status')
  status(): DemoStatus {
    if (!this.config.DEMO_MODE) {
      throw AppError.notFound('Demo');
    }
    return this.demo.status();
  }
}
