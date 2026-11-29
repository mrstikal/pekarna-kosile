import { Inject, Injectable } from '@nestjs/common';
import type { CalendarConfig, DayInfo } from '@bakery/domain';
import { dayInfo, datesBetween, diffDays } from '@bakery/domain';
import type { Db } from '@bakery/db';
import { calendarExceptions, tenantSettings } from '@bakery/db';
import { eq } from 'drizzle-orm';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';

@Injectable()
export class CalendarService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async calendarConfig(tenantId: string): Promise<CalendarConfig> {
    const settingsRows = await this.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    if (!settingsRows[0]) {
      throw AppError.notFound('Pekárna');
    }
    const exceptionRows = await this.db
      .select()
      .from(calendarExceptions)
      .where(eq(calendarExceptions.tenantId, tenantId));
    return {
      openWeekdays: settingsRows[0].openWeekdays,
      exceptions: exceptionRows.map((row) => ({ date: row.date, isOpen: row.isOpen, note: row.note })),
    };
  }

  async days(tenantId: string, from: string, to: string): Promise<DayInfo[]> {
    if (from > to) {
      throw AppError.validation([{ path: 'from', message: 'Počáteční datum musí být před koncovým.' }]);
    }
    if (diffDays(from, to) > 119) {
      throw AppError.validation([{ path: 'to', message: 'Rozsah kalendáře je nejvýše 120 dní.' }]);
    }
    const config = await this.calendarConfig(tenantId);
    return datesBetween(from, to).map((date) => dayInfo(date, config));
  }
}
