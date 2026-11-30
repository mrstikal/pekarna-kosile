import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { MetaDto } from '@bakery/contracts';
import { weekday } from '@bakery/domain';
import { pickupSlots, shifts, waves } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq } from 'drizzle-orm';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import type { RequestContext } from '../auth/request-context';
import { Ctx } from '../auth/ctx.decorator';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { TenantGuard } from './tenant.guard';

@Controller('t/:slug/meta')
@UseGuards(TenantGuard)
export class MetaController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get()
  async getMeta(@Ctx() ctx: RequestContext): Promise<MetaDto> {
    const slotRows = await this.db
      .select()
      .from(pickupSlots)
      .where(eq(pickupSlots.tenantId, ctx.tenant.id))
      .orderBy(pickupSlots.sortOrder);
    const waveRows = await this.db
      .select()
      .from(waves)
      .where(eq(waves.tenantId, ctx.tenant.id))
      .orderBy(waves.sortOrder);
    const settings = ctx.settings;
    const now = this.clock.business(settings.timezone);
    const shiftRows = await this.db
      .select({ endMinute: shifts.endMinute })
      .from(shifts)
      .where(and(eq(shifts.tenantId, ctx.tenant.id), eq(shifts.weekday, weekday(now.date))));
    const bakerShiftEndMinute =
      shiftRows.length > 0 ? Math.max(...shiftRows.map((row) => row.endMinute)) : settings.closingMinute;

    return {
      tenant: {
        slug: ctx.tenant.slug,
        name: ctx.tenant.name,
        address: settings.address,
        contactPhone: settings.contactPhone,
      },
      now: { ...now, bakerShiftEndMinute },
      demoMode: this.config.DEMO_MODE,
      settings: {
        openingMinute: settings.openingMinute,
        closingMinute: settings.closingMinute,
        planCutoffMinute: settings.planCutoffMinute,
        orderReminderMinute: settings.orderReminderMinute,
        orderDeadlineMinute: settings.orderDeadlineMinute,
        prepWindowStartMinute: settings.prepWindowStartMinute,
        prepWindowEndMinute: settings.prepWindowEndMinute,
        sameDayLeadMinutes: settings.sameDayLeadMinutes,
        noShowGraceMinutes: settings.noShowGraceMinutes,
        noShowBlockThreshold: settings.noShowBlockThreshold,
        noShowWindowDays: settings.noShowWindowDays,
        horizonDays: settings.horizonDays,
        seasonalHorizonDays: settings.seasonalHorizonDays,
        onlineMaxLineQty: settings.onlineMaxLineQty,
        onlineMaxTotalQty: settings.onlineMaxTotalQty,
        walkinSafetyPermille: settings.walkinSafetyPermille,
        laborEfficiencyPermille: settings.laborEfficiencyPermille,
        targetMarginPermille: settings.targetMarginPermille,
      },
      slots: slotRows.map((slot) => ({ id: slot.id, startMinute: slot.startMinute, endMinute: slot.endMinute })),
      waves: waveRows.map((wave) => ({
        id: wave.id,
        code: wave.code,
        name: wave.name,
        readyMinute: wave.readyMinute,
      })),
    };
  }
}
