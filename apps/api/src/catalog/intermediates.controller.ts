import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { IdSchema, IntermediateDto, IntermediateInput } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantGuard } from '../tenancy/tenant.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { IntermediatesService } from './intermediates.service';

@Controller('t/:slug/intermediates')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class IntermediatesController {
  constructor(private readonly intermediates: IntermediatesService) {}

  @Get()
  list(@Ctx() ctx: RequestContext): Promise<IntermediateDto[]> {
    return this.intermediates.list(ctx.tenant.id);
  }

  @Post()
  create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(IntermediateInput)) body: IntermediateInput,
  ): Promise<IntermediateDto> {
    return this.intermediates.create(ctx.tenant.id, body);
  }

  @Get(':id')
  detail(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<IntermediateDto> {
    return this.intermediates.detail(ctx.tenant.id, id);
  }

  @Put(':id')
  update(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(IntermediateInput)) body: IntermediateInput,
  ): Promise<IntermediateDto> {
    return this.intermediates.update(ctx.tenant.id, id, body);
  }
}
