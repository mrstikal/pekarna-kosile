import type { LocalDate } from './time';
import { addDays } from './time';

export interface WorkdayStartInput {
  today: LocalDate;
  nowMinute: number;
  /** Minute after which today is over for the viewer; null keeps today (e.g. the owner). */
  endMinute: number | null;
  /** Calendar days from today on, with their open flag. */
  days: { date: LocalDate; isOpen: boolean }[];
}

export interface WorkdayStartResult {
  hideToday: boolean;
  defaultDate: LocalDate;
}

/**
 * Today is hidden once the viewer's working day ended (or when the bakery is closed today);
 * the default date then moves to the next open day, falling back to tomorrow.
 */
export function workdayStart(input: WorkdayStartInput): WorkdayStartResult {
  const { today, nowMinute, endMinute, days } = input;
  if (endMinute === null) {
    return { hideToday: false, defaultDate: today };
  }
  const todayClosed = days.some((day) => day.date === today && !day.isOpen);
  if (!todayClosed && nowMinute < endMinute) {
    return { hideToday: false, defaultDate: today };
  }
  const nextOpen = days.find((day) => day.date > today && day.isOpen);
  return { hideToday: true, defaultDate: nextOpen?.date ?? addDays(today, 1) };
}
