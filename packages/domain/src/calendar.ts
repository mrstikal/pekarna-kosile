import { holidayName as getHolidayName } from './holidays';
import { addDays, LocalDate, weekday } from './time';

export interface CalendarConfig {
  openWeekdays: number[];
  exceptions: { date: LocalDate; isOpen: boolean; note: string }[];
}

export type ClosedReason = 'WEEKDAY' | 'HOLIDAY' | 'EXCEPTION';

export interface DayInfo {
  date: LocalDate;
  isOpen: boolean;
  reason: ClosedReason | null;
  note: string | null;
  holidayName: string | null;
}

export function dayInfo(date: LocalDate, cfg: CalendarConfig): DayInfo {
  const exception = cfg.exceptions.find((item) => item.date === date);
  if (exception) {
    return {
      date,
      isOpen: exception.isOpen,
      reason: exception.isOpen ? null : 'EXCEPTION',
      note: exception.note || null,
      holidayName: null,
    };
  }

  const holiday = getHolidayName(date);
  if (holiday) {
    return { date, isOpen: false, reason: 'HOLIDAY', note: null, holidayName: holiday };
  }

  if (!cfg.openWeekdays.includes(weekday(date))) {
    return { date, isOpen: false, reason: 'WEEKDAY', note: null, holidayName: null };
  }

  return { date, isOpen: true, reason: null, note: null, holidayName: null };
}

export function isOpenDay(date: LocalDate, cfg: CalendarConfig): boolean {
  return dayInfo(date, cfg).isOpen;
}

export function nextOpenDay(after: LocalDate, cfg: CalendarConfig, maxDays = 30): LocalDate | null {
  let current = after;
  for (let i = 0; i < maxDays; i += 1) {
    current = addDays(current, 1);
    if (isOpenDay(current, cfg)) {
      return current;
    }
  }
  return null;
}
