import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AvailabilityDto, AvailabilityQuery } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { ReservationAvailabilityService } from './reservation-availability.service';

@Controller('t/:slug/availability')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class AvailabilityController {
  constructor(private readonly reservations: ReservationAvailabilityService) {}

  @Get()
  get(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(AvailabilityQuery)) query: AvailabilityQuery,
  ): Promise<AvailabilityDto> {
    return this.reservations.availabilityForDay(
      ctx.tenant.id,
      query.date,
      'PHONE',
      false,
      ctx.settings.timezone,
    );
  }
}
