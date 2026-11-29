import { describe, expect, it } from 'vitest';
import { CalendarConfig, dayInfo, isOpenDay, nextOpenDay } from './calendar';

const baseConfig: CalendarConfig = { openWeekdays: [1, 2, 3, 4, 5, 6], exceptions: [] };

describe('dayInfo', () => {
  it('closes a public holiday', () => {
    const info = dayInfo('2026-12-24', baseConfig);
    expect(info.isOpen).toBe(false);
    expect(info.reason).toBe('HOLIDAY');
    expect(info.holidayName).toBe('Štědrý den');
  });

  it('closes a Sunday', () => {
    const info = dayInfo('2026-12-06', baseConfig);
    expect(info.isOpen).toBe(false);
    expect(info.reason).toBe('WEEKDAY');
  });

  it('opens a regular Wednesday', () => {
    const info = dayInfo('2026-12-02', baseConfig);
    expect(info.isOpen).toBe(true);
    expect(info.reason).toBeNull();
  });

  it('lets an exception open a holiday', () => {
    const config: CalendarConfig = {
      openWeekdays: [1, 2, 3, 4, 5, 6],
      exceptions: [{ date: '2026-12-24', isOpen: true, note: '' }],
    };
    expect(isOpenDay('2026-12-24', config)).toBe(true);
  });

  it('closes a day by exception and keeps the note', () => {
    const config: CalendarConfig = {
      openWeekdays: [1, 2, 3, 4, 5, 6],
      exceptions: [{ date: '2026-12-09', isOpen: false, note: 'Sanitární den' }],
    };
    const info = dayInfo('2026-12-09', config);
    expect(info.isOpen).toBe(false);
    expect(info.reason).toBe('EXCEPTION');
    expect(info.note).toBe('Sanitární den');
  });
});

describe('nextOpenDay', () => {
  it('skips the Christmas holidays and Sunday', () => {
    expect(nextOpenDay('2026-12-23', baseConfig)).toBe('2026-12-28');
  });
});
