import { Inject, Injectable } from '@nestjs/common';
import { tenantSettings, tenants } from '@bakery/db';
import type { Db } from '@bakery/db';
import type { OperationsSettings } from '@bakery/domain';
import { eq } from 'drizzle-orm';
import type { SettingsRow, TenantRow } from '../auth/request-context';
import { DB } from '../db/db.tokens';

@Injectable()
export class TenantService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async findBySlug(slug: string): Promise<{ tenant: TenantRow; settings: SettingsRow } | null> {
    const rows = await this.db
      .select({ tenant: tenants, settings: tenantSettings })
      .from(tenants)
      .innerJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
      .where(eq(tenants.slug, slug))
      .limit(1);
    return rows[0] ?? null;
  }

  toOperationsSettings(row: SettingsRow): OperationsSettings {
    return {
      openingMinute: row.openingMinute,
      closingMinute: row.closingMinute,
      planCutoffMinute: row.planCutoffMinute,
      orderReminderMinute: row.orderReminderMinute,
      orderDeadlineMinute: row.orderDeadlineMinute,
      prepWindowStartMinute: row.prepWindowStartMinute,
      prepWindowEndMinute: row.prepWindowEndMinute,
      sameDayLeadMinutes: row.sameDayLeadMinutes,
      noShowGraceMinutes: row.noShowGraceMinutes,
      noShowBlockThreshold: row.noShowBlockThreshold,
      noShowWindowDays: row.noShowWindowDays,
      horizonDays: row.horizonDays,
      seasonalHorizonDays: row.seasonalHorizonDays,
      onlineMaxLineQty: row.onlineMaxLineQty,
      onlineMaxTotalQty: row.onlineMaxTotalQty,
      walkinSafetyPermille: row.walkinSafetyPermille,
      laborEfficiencyPermille: row.laborEfficiencyPermille,
      targetMarginPermille: row.targetMarginPermille,
    };
  }
}
