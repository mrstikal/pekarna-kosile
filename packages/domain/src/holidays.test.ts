import { describe, expect, it } from 'vitest';
import { czechPublicHolidays, easterSunday, holidayName } from './holidays';

describe('easterSunday', () => {
  it('computes Easter Sunday', () => {
    expect(easterSunday(2024)).toBe('2024-03-31');
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
  });
});

describe('czechPublicHolidays', () => {
  it('lists the 13 Czech public holidays of 2026', () => {
    const holidays = czechPublicHolidays(2026);
    expect(holidays).toHaveLength(13);
    const dates = holidays.map((holiday) => holiday.date);
    expect(dates).toContain('2026-04-03');
    expect(dates).toContain('2026-04-06');
    expect(dates).toContain('2026-12-24');
  });
});

describe('holidayName', () => {
  it('returns the Czech name', () => {
    expect(holidayName('2026-11-17')).toBe(
      'Den boje za svobodu a demokracii a Mezinárodní den studentstva',
    );
    expect(holidayName('2026-11-18')).toBeNull();
  });
});
