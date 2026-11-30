import { describe, expect, it } from 'vitest';
import { formatPhone, formatQuantity, lastPiecesCs, normalizePhone, normalizeSearch, pluralCs } from './czech';

describe('pluralCs', () => {
  it('selects the Czech plural form', () => {
    expect(pluralCs(1, 'kus', 'kusy', 'kusů')).toBe('kus');
    expect(pluralCs(3, 'kus', 'kusy', 'kusů')).toBe('kusy');
    expect(pluralCs(5, 'kus', 'kusy', 'kusů')).toBe('kusů');
    expect(pluralCs(0, 'kus', 'kusy', 'kusů')).toBe('kusů');
  });
});

describe('formatQuantity', () => {
  it('formats grams, litres and pieces', () => {
    expect(formatQuantity(800, 'g')).toBe('800 g');
    expect(formatQuantity(1500, 'g')).toBe('1,5 kg');
    expect(formatQuantity(25000, 'g')).toBe('25 kg');
    expect(formatQuantity(2000, 'ml')).toBe('2 l');
    expect(formatQuantity(12, 'pcs')).toBe('12 ks');
  });
});

describe('normalizePhone', () => {
  it('normalizes Czech numbers to +420 form', () => {
    expect(normalizePhone('777 123 456')).toBe('+420777123456');
    expect(normalizePhone('00420777123456')).toBe('+420777123456');
    expect(normalizePhone('+420 777-123-456')).toBe('+420777123456');
  });

  it('rejects unusable numbers', () => {
    expect(normalizePhone('123')).toBeNull();
    expect(normalizePhone('+421777123456')).toBeNull();
  });
});

describe('formatPhone', () => {
  it('formats a normalized number', () => {
    expect(formatPhone('+420777123456')).toBe('+420 777 123 456');
  });
});

describe('normalizeSearch', () => {
  it('strips diacritics and collapses whitespace', () => {
    expect(normalizeSearch('  Kučerová  Jana ')).toBe('kucerova jana');
  });
});

describe('lastPiecesCs', () => {
  it('uses the correct Czech forms', () => {
    expect(lastPiecesCs(1)).toBe('Poslední kus');
    expect(lastPiecesCs(2)).toBe('Poslední 2 kusy');
    expect(lastPiecesCs(4)).toBe('Poslední 4 kusy');
    expect(lastPiecesCs(5)).toBe('Posledních 5 kusů');
  });
});
