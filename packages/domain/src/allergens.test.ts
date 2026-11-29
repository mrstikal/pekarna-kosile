import { describe, expect, it } from 'vitest';
import { ALLERGENS, allergenName } from './allergens';

describe('ALLERGENS', () => {
  it('lists all 14 EU allergens', () => {
    expect(ALLERGENS).toHaveLength(14);
    expect(ALLERGENS[0]).toEqual({ code: 1, name: 'Obiloviny obsahující lepek' });
    expect(allergenName(7)).toBe('Mléko');
    expect(allergenName(99)).toBeNull();
  });
});
