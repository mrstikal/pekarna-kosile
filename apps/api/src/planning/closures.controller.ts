import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ClosureDto, ClosureInput, LocalDateSchema } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { ClosuresService } from './closures.service';

@Controller('t/:slug/closures')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class ClosuresController {
  constructor(private readonly closures: ClosuresService) {}

  @Get(':date')
  get(
    @Ctx() ctx: RequestContext,
    @Param('date', new ZodValidationPipe(LocalDateSchema)) date: string,
  ): Promise<ClosureDto> {
    return this.closures.get(ctx.tenant.id, date, ctx.settings.timezone);
  }

  @Put(':date')
  save(
    @Ctx() ctx: RequestContext,
    @Param('date', new ZodValidationPipe(LocalDateSchema)) date: string,
    @Body(new ZodValidationPipe(ClosureInput)) body: ClosureInput,
  ): Promise<ClosureDto> {
    return this.closures.save(ctx, date, body);
  }
}
