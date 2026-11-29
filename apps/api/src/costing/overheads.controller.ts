import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { MonthSchema, OverheadInput, OverheadMonthDto } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { OverheadsService } from './overheads.service';

@Controller('t/:slug/overheads')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class OverheadsController {
  constructor(private readonly overheads: OverheadsService) {}

  @Get(':month')
  get(
    @Ctx() ctx: RequestContext,
    @Param('month', new ZodValidationPipe(MonthSchema)) month: string,
  ): Promise<OverheadMonthDto> {
    return this.overheads.get(ctx.tenant.id, month);
  }

  @Put(':month')
  save(
    @Ctx() ctx: RequestContext,
    @Param('month', new ZodValidationPipe(MonthSchema)) month: string,
    @Body(new ZodValidationPipe(OverheadInput)) body: OverheadInput,
  ): Promise<OverheadMonthDto> {
    return this.overheads.save(ctx.tenant.id, month, body);
  }
}
