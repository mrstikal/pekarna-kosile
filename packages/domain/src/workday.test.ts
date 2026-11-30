import { describe, expect, it } from 'vitest';
import { workdayStart } from './workday';

const week = [
  { date: '2026-12-05', isOpen: true },
  { date: '2026-12-06', isOpen: false },
  { date: '2026-12-07', isOpen: true },
];

describe('workdayStart', () => {
  it('keeps today during the working day', () => {
    expect(workdayStart({ today: '2026-12-05', nowMinute: 899, endMinute: 900, days: week })).toEqual({
      hideToday: false,
      defaultDate: '2026-12-05',
    });
  });

  it('hides today from the end of the working day and moves to the next open day', () => {
    expect(workdayStart({ today: '2026-12-05', nowMinute: 900, endMinute: 900, days: week })).toEqual({
      hideToday: true,
      defaultDate: '2026-12-07',
    });
  });

  it('hides a closed today even before the end minute', () => {
    expect(workdayStart({ today: '2026-12-06', nowMinute: 600, endMinute: 900, days: week.slice(1) })).toEqual({
      hideToday: true,
      defaultDate: '2026-12-07',
    });
  });

  it('falls back to tomorrow when no open day is known', () => {
    expect(workdayStart({ today: '2026-12-05', nowMinute: 960, endMinute: 900, days: [] })).toEqual({
      hideToday: true,
      defaultDate: '2026-12-06',
    });
  });

  it('keeps today for viewers without a working-day end', () => {
    expect(workdayStart({ today: '2026-12-06', nowMinute: 1200, endMinute: null, days: week.slice(1) })).toEqual({
      hideToday: false,
      defaultDate: '2026-12-06',
    });
  });
});
