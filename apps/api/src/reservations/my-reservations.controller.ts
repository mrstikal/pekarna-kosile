import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IdSchema, MyReservationInput, ReservationDto } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { ReservationsService } from './reservations.service';

@Controller('t/:slug/my/reservations')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('CUSTOMER')
export class MyReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Get()
  list(@Ctx() ctx: RequestContext): Promise<ReservationDto[]> {
    return this.reservations.myList(ctx.tenant.id, ctx);
  }

  @Post()
  async create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(MyReservationInput)) body: MyReservationInput,
  ): Promise<ReservationDto> {
    const { warnings: _warnings, ...dto } = await this.reservations.create(ctx, body, 'ONLINE', ctx.user!.id);
    return dto;
  }

  @Post(':id/cancel')
  cancel(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<ReservationDto> {
    return this.reservations.cancelByCustomer(ctx, id);
  }
}
