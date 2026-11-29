import { describe, expect, it } from 'vitest';
import { formatCzk, parseCzk, priceExclVat, roundHalfUp } from './money';

function normalize(value: string): string {
  return value.replace(/[\u00a0\u202f]/g, ' ');
}

describe('roundHalfUp', () => {
  it('rounds halves away from zero', () => {
    expect(roundHalfUp(2.5)).toBe(3);
    expect(roundHalfUp(-2.5)).toBe(-3);
    expect(roundHalfUp(2.4)).toBe(2);
  });
});

describe('formatCzk', () => {
  it('formats haléře as Czech crowns', () => {
    expect(normalize(formatCzk(590))).toBe('5,90 Kč');
    expect(normalize(formatCzk(123450))).toBe('1 234,50 Kč');
  });
});

describe('parseCzk', () => {
  it('parses Czech amounts', () => {
    expect(parseCzk('5,90')).toBe(590);
    expect(parseCzk('62')).toBe(6200);
    expect(parseCzk('1 234,50')).toBe(123450);
  });

  it('rejects invalid input', () => {
    expect(() => parseCzk('abc')).toThrow();
  });
});

describe('priceExclVat', () => {
  it('removes VAT from the price', () => {
    expect(priceExclVat(5900, 120)).toBe(5268);
  });
});
