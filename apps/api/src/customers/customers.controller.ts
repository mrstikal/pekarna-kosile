import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  CustomerDetailDto,
  CustomerDto,
  CustomerInput,
  CustomerPatchInput,
  CustomerQuery,
  IdSchema,
} from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ClockService } from '../common/clock.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { CustomersService, CustomerDtoOptions } from './customers.service';

function optionsFor(ctx: RequestContext, clock: ClockService): CustomerDtoOptions {
  return {
    today: clock.today(ctx.settings.timezone),
    noShowWindowDays: ctx.settings.noShowWindowDays,
    noShowBlockThreshold: ctx.settings.noShowBlockThreshold,
  };
}

@Controller('t/:slug/customers')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class CustomersController {
  constructor(
    private readonly customers: CustomersService,
    private readonly clock: ClockService,
  ) {}

  @Get()
  list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(CustomerQuery)) query: CustomerQuery,
  ): Promise<CustomerDto[]> {
    return this.customers.list(ctx.tenant.id, query, optionsFor(ctx, this.clock));
  }

  @Post()
  create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(CustomerInput)) body: CustomerInput,
  ): Promise<CustomerDto> {
    return this.customers.create(ctx.tenant.id, body, ctx.user!.id, optionsFor(ctx, this.clock));
  }

  @Get(':id')
  detail(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<CustomerDetailDto> {
    return this.customers.detail(ctx.tenant.id, id, optionsFor(ctx, this.clock));
  }

  @Patch(':id')
  patch(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(CustomerPatchInput)) body: CustomerPatchInput,
  ): Promise<CustomerDto> {
    return this.customers.patch(ctx.tenant.id, id, body, optionsFor(ctx, this.clock));
  }
}
