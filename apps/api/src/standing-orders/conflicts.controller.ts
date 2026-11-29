import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ConflictDto, ConflictQuery, IdSchema } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { StandingOrdersService } from './standing-orders.service';

@Controller('t/:slug/standing-order-conflicts')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class ConflictsController {
  constructor(private readonly standingOrders: StandingOrdersService) {}

  @Get()
  list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(ConflictQuery)) query: ConflictQuery,
  ): Promise<ConflictDto[]> {
    return this.standingOrders.listConflicts(ctx.tenant.id, query);
  }

  @Post(':id/resolve')
  resolve(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<ConflictDto> {
    return this.standingOrders.resolveConflict(ctx.tenant.id, id);
  }
}
