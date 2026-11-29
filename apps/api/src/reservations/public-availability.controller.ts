import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AvailabilityDto, AvailabilityQuery } from '@bakery/contracts';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { ReservationAvailabilityService } from './reservation-availability.service';

@Controller('t/:slug/public/availability')
@UseGuards(TenantGuard)
export class PublicAvailabilityController {
  constructor(private readonly reservations: ReservationAvailabilityService) {}

  @Get()
  get(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(AvailabilityQuery)) query: AvailabilityQuery,
  ): Promise<AvailabilityDto> {
    return this.reservations.availabilityForDay(
      ctx.tenant.id,
      query.date,
      'ONLINE',
      true,
      ctx.settings.timezone,
    );
  }
}
