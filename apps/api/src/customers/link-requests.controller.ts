import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IdSchema, LinkRequestDto, LinkRequestQuery } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ClockService } from '../common/clock.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { CustomersService } from './customers.service';

@Controller('t/:slug/customer-link-requests')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class LinkRequestsController {
  constructor(
    private readonly customers: CustomersService,
    private readonly clock: ClockService,
  ) {}

  @Get()
  list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(LinkRequestQuery)) query: LinkRequestQuery,
  ): Promise<LinkRequestDto[]> {
    return this.customers.listLinkRequests(ctx.tenant.id, query);
  }

  @Post(':id/approve')
  approve(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<LinkRequestDto> {
    return this.customers.approveLinkRequest(ctx.tenant.id, id, ctx.user!.id, this.clock.now());
  }

  @Post(':id/reject')
  reject(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<LinkRequestDto> {
    return this.customers.rejectLinkRequest(ctx.tenant.id, id, ctx.user!.id, this.clock.now());
  }
}
