import { DateTime } from 'luxon';

export type LocalDate = string;

export interface BusinessMoment {
  date: LocalDate;
  minute: number;
}

export const DEFAULT_TZ = 'Europe/Prague';

const WEEKDAYS_CS = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];

function utc(date: LocalDate): DateTime {
  const value = DateTime.fromISO(date, { zone: 'UTC' });
  if (!value.isValid) {
    throw new Error(`Neplatné datum: ${date}`);
  }
  return value;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function toBusinessMoment(instant: Date, tz = DEFAULT_TZ): BusinessMoment {
  const value = DateTime.fromJSDate(instant, { zone: tz });
  if (!value.isValid) {
    throw new Error(`Neplatné datum: ${instant.toString()}`);
  }
  return { date: value.toISODate()!, minute: value.hour * 60 + value.minute };
}

export function toInstant(date: LocalDate, minute: number, tz = DEFAULT_TZ): Date {
  const value = utc(date);
  return DateTime.fromObject(
    {
      year: value.year,
      month: value.month,
      day: value.day,
      hour: Math.floor(minute / 60),
      minute: minute % 60,
    },
    { zone: tz },
  ).toJSDate();
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return utc(date).plus({ days }).toISODate()!;
}

export function diffDays(a: LocalDate, b: LocalDate): number {
  return Math.round(utc(b).diff(utc(a), 'days').days);
}

export function weekday(date: LocalDate): number {
  return utc(date).weekday;
}

export function compareDates(a: LocalDate, b: LocalDate): number {
  return Math.sign(utc(a).toMillis() - utc(b).toMillis());
}

export function isValidLocalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = DateTime.fromISO(value, { zone: 'UTC' });
  return parsed.isValid && parsed.toISODate() === value;
}

export function datesBetween(from: LocalDate, to: LocalDate): LocalDate[] {
  const dates: LocalDate[] = [];
  let current = from;
  while (compareDates(current, to) <= 0) {
    dates.push(current);
    current = addDays(current, 1);
  }
  return dates;
}

export function monthOf(date: LocalDate): string {
  return date.slice(0, 7);
}

export function previousMonth(month: string): string {
  return utc(`${month}-01`).minus({ months: 1 }).toFormat('yyyy-MM');
}

export function monthStart(month: string): LocalDate {
  return `${month}-01`;
}

export function monthEnd(month: string): LocalDate {
  return utc(`${month}-01`).endOf('month').toISODate()!;
}

function dateShortCs(date: LocalDate): string {
  const value = utc(date);
  return `${WEEKDAYS_CS[value.weekday - 1]} ${value.day}. ${value.month}.`;
}

export function formatDateCs(date: LocalDate): string {
  return `${dateShortCs(date)} ${utc(date).year}`;
}

export function formatDateShortCs(date: LocalDate): string {
  return dateShortCs(date);
}

export function formatMinute(minute: number): string {
  return `${Math.floor(minute / 60)}:${pad2(minute % 60)}`;
}

export function parseMinute(input: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(input.trim());
  if (!match) {
    throw new Error(`Neplatný čas: ${input}`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59 || hours > 23) {
    throw new Error(`Neplatný čas: ${input}`);
  }
  return hours * 60 + minutes;
}

export function isoWeekStart(date: LocalDate): LocalDate {
  const value = utc(date);
  return value.minus({ days: value.weekday - 1 }).toISODate()!;
}
