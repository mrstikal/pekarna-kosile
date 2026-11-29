import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  CreateReservationResultDto,
  IdSchema,
  ReservationDetailDto,
  ReservationDto,
  ReservationListQuery,
  StaffReservationInput,
} from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { ReservationsService } from './reservations.service';

@Controller('t/:slug/reservations')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class StaffReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Get()
  list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(ReservationListQuery)) query: ReservationListQuery,
  ): Promise<ReservationDto[]> {
    return this.reservations.list(ctx.tenant.id, query);
  }

  @Get(':id')
  get(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<ReservationDetailDto> {
    return this.reservations.get(ctx.tenant.id, id);
  }

  @Post()
  create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(StaffReservationInput)) body: StaffReservationInput,
  ): Promise<CreateReservationResultDto> {
    return this.reservations.create(ctx, body, 'PHONE', ctx.user!.id);
  }
}
