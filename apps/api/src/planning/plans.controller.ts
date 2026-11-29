import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import {
  LocalDateSchema,
  PlanViewDto,
  TaskCheckInput,
  WalkinOverridesInput,
} from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { PlanViewService } from './plan-view.service';

@Controller('t/:slug/plans')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF', 'BAKER')
export class PlansController {
  constructor(private readonly plans: PlanViewService) {}

  @Get(':date')
  get(
    @Ctx() ctx: RequestContext,
    @Param('date', new ZodValidationPipe(LocalDateSchema)) date: string,
  ): Promise<PlanViewDto> {
    return this.plans.get(ctx, date);
  }

  @Post(':date/close')
  @Roles('OWNER')
  close(
    @Ctx() ctx: RequestContext,
    @Param('date', new ZodValidationPipe(LocalDateSchema)) date: string,
  ): Promise<PlanViewDto> {
    return this.plans.closePlan(ctx, date);
  }

  @Post(':date/release-walkin')
  @Roles('OWNER', 'STAFF')
  releaseWalkin(
    @Ctx() ctx: RequestContext,
    @Param('date', new ZodValidationPipe(LocalDateSchema)) date: string,
  ): Promise<PlanViewDto> {
    return this.plans.releaseWalkin(ctx, date);
  }

  @Put(':date/walkin-overrides')
  @Roles('OWNER')
  setOverrides(
    @Ctx() ctx: RequestContext,
    @Param('date', new ZodValidationPipe(LocalDateSchema)) date: string,
    @Body(new ZodValidationPipe(WalkinOverridesInput)) body: WalkinOverridesInput,
  ): Promise<PlanViewDto> {
    return this.plans.setOverrides(ctx, date, body);
  }

  @Post(':date/tasks/check')
  @Roles('OWNER', 'BAKER')
  checkTask(
    @Ctx() ctx: RequestContext,
    @Param('date', new ZodValidationPipe(LocalDateSchema)) date: string,
    @Body(new ZodValidationPipe(TaskCheckInput)) body: TaskCheckInput,
  ): Promise<{ taskKey: string; checked: boolean }> {
    return this.plans.checkTask(ctx, date, body);
  }
}
