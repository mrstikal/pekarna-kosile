import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { IdSchema, StandingOrderDto, StandingOrderInput } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { StandingOrdersService } from './standing-orders.service';

@Controller('t/:slug/standing-orders')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class StandingOrdersController {
  constructor(private readonly standingOrders: StandingOrdersService) {}

  @Get()
  list(@Ctx() ctx: RequestContext): Promise<StandingOrderDto[]> {
    return this.standingOrders.list(ctx.tenant.id);
  }

  @Post()
  create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(StandingOrderInput)) body: StandingOrderInput,
  ): Promise<StandingOrderDto> {
    return this.standingOrders.create(ctx.tenant.id, body);
  }

  @Put(':id')
  update(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(StandingOrderInput)) body: StandingOrderInput,
  ): Promise<StandingOrderDto> {
    return this.standingOrders.update(ctx.tenant.id, id, body);
  }
}
