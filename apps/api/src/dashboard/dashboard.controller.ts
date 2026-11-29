import { Controller, Get, UseGuards } from '@nestjs/common';
import { DashboardDto } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantGuard } from '../tenancy/tenant.guard';
import { DashboardService } from './dashboard.service';

@Controller('t/:slug/dashboard')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  get(@Ctx() ctx: RequestContext): Promise<DashboardDto> {
    return this.dashboard.dashboard(ctx);
  }
}
