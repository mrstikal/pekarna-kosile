import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CalendarQuery, DayInfoDto } from '@bakery/contracts';
import { addDays } from '@bakery/domain';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ClockService } from '../common/clock.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { CalendarService } from './calendar.service';

@Controller('t/:slug')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF', 'BAKER')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('calendar')
  async days(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(CalendarQuery)) query: CalendarQuery,
  ): Promise<DayInfoDto[]> {
    const days = await this.calendar.days(ctx.tenant.id, query.from, query.to);
    return days.map((day) => ({
      date: day.date,
      isOpen: day.isOpen,
      reason: day.reason,
      note: day.note,
      holidayName: day.holidayName,
    }));
  }
}

@Controller('t/:slug/public')
@UseGuards(TenantGuard)
export class PublicDaysController {
  constructor(
    private readonly calendar: CalendarService,
    private readonly clock: ClockService,
  ) {}

  @Get('days')
  async days(@Ctx() ctx: RequestContext): Promise<DayInfoDto[]> {
    const today = this.clock.business(ctx.settings.timezone).date;
    const days = await this.calendar.days(
      ctx.tenant.id,
      today,
      addDays(today, ctx.settings.seasonalHorizonDays),
    );
    return days.map((day) => ({
      date: day.date,
      isOpen: day.isOpen,
      reason: day.reason,
      note: day.note,
      holidayName: day.holidayName,
    }));
  }
}
