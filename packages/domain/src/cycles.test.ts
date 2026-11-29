import { describe, expect, it } from 'vitest';
import { cycleCloseMoment, cycleDeliveryDateFor, isMomentReached, orderDeadlineMoment, orderReminderMoment } from './cycles';
import { kosileSettings } from './kosile.fixture';

describe('order cycles', () => {
  it('maps a prep-day-before production to the previous delivery', () => {
    expect(cycleDeliveryDateFor('2026-12-02', true)).toBe('2026-12-01');
    expect(cycleDeliveryDateFor('2026-12-02', false)).toBe('2026-12-02');
  });

  it('closes a cycle on the previous day at the cutoff', () => {
    expect(cycleCloseMoment('2026-12-02', kosileSettings)).toEqual({ date: '2026-12-01', minute: 960 });
  });

  it('compares business moments', () => {
    const target = { date: '2026-12-01', minute: 960 };
    expect(isMomentReached({ date: '2026-12-01', minute: 959 }, target)).toBe(false);
    expect(isMomentReached({ date: '2026-12-01', minute: 960 }, target)).toBe(true);
    expect(isMomentReached({ date: '2026-12-02', minute: 0 }, target)).toBe(true);
  });

  it('computes the order reminder and deadline moments', () => {
    expect(orderReminderMoment('2026-12-02', kosileSettings)).toEqual({ date: '2026-12-01', minute: 1020 });
    expect(orderDeadlineMoment('2026-12-02', kosileSettings)).toEqual({ date: '2026-12-01', minute: 1080 });
  });
});
