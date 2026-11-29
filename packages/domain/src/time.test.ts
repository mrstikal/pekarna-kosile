import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareDates,
  datesBetween,
  diffDays,
  formatDateCs,
  formatDateShortCs,
  formatMinute,
  isoWeekStart,
  isValidLocalDate,
  monthEnd,
  monthOf,
  parseMinute,
  toBusinessMoment,
  toInstant,
  weekday,
} from './time';

describe('business clock', () => {
  it('converts a winter instant to a business moment', () => {
    expect(toBusinessMoment(new Date('2026-12-01T08:30:00Z'))).toEqual({ date: '2026-12-01', minute: 570 });
  });

  it('converts a summer instant to a business moment', () => {
    expect(toBusinessMoment(new Date('2026-07-01T08:30:00Z'))).toEqual({ date: '2026-07-01', minute: 630 });
  });

  it('converts a business moment back to an instant', () => {
    expect(toInstant('2026-12-01', 405).toISOString()).toBe('2026-12-01T05:45:00.000Z');
  });

  it('handles the end of summer time', () => {
    expect(toBusinessMoment(new Date('2026-10-25T01:30:00Z'))).toEqual({ date: '2026-10-25', minute: 150 });
  });

  it('moves a nonexistent time forward at the start of summer time', () => {
    expect(toBusinessMoment(toInstant('2026-03-29', 150))).toEqual({ date: '2026-03-29', minute: 210 });
  });

  it('rejects an invalid Date', () => {
    expect(() => toBusinessMoment(new Date('not-a-date'))).toThrow('Neplatné datum');
  });
});

describe('date arithmetic', () => {
  it('computes weekdays and day differences', () => {
    expect(weekday('2026-12-01')).toBe(2);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDays('2026-12-01', '2026-12-08')).toBe(7);
    expect(compareDates('2026-12-01', '2026-12-02')).toBeLessThan(0);
  });

  it('lists inclusive date ranges', () => {
    expect(datesBetween('2026-12-01', '2026-12-03')).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('works with months', () => {
    expect(monthOf('2026-12-01')).toBe('2026-12');
    expect(monthEnd('2026-02')).toBe('2026-02-28');
  });
});

describe('isValidLocalDate', () => {
  it('accepts real calendar dates', () => {
    expect(isValidLocalDate('2026-12-01')).toBe(true);
    expect(isValidLocalDate('2028-02-29')).toBe(true);
  });

  it('rejects malformed and non-existent dates without throwing', () => {
    expect(isValidLocalDate('2026-02-30')).toBe(false);
    expect(isValidLocalDate('2026-13-01')).toBe(false);
    expect(isValidLocalDate('2026-1-1')).toBe(false);
    expect(isValidLocalDate('')).toBe(false);
  });
});

describe('Czech date and time formatting', () => {
  it('formats dates', () => {
    expect(formatDateCs('2026-12-01')).toBe('út 1. 12. 2026');
    expect(formatDateShortCs('2026-12-01')).toBe('út 1. 12.');
  });

  it('formats and parses minutes', () => {
    expect(formatMinute(405)).toBe('6:45');
    expect(parseMinute('12:30')).toBe(750);
  });

  it('finds the ISO week start', () => {
    expect(isoWeekStart('2026-12-03')).toBe('2026-11-30');
  });
});
