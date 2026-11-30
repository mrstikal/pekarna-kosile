'use client';

import { parseMinute } from '@bakery/domain';

export function timeInputValue(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

export function minuteFromInput(value: string): number {
  if (value === '') {
    return 0;
  }
  try {
    return parseMinute(value);
  } catch {
    return 0;
  }
}

export function percentFromPermille(permille: number): string {
  return (permille / 10).toFixed(1);
}

export function permilleFromPercent(value: string): number {
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 10)) : 0;
}

export const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Po',
  2: 'Út',
  3: 'St',
  4: 'Čt',
  5: 'Pá',
  6: 'So',
  7: 'Ne',
};
