import { describe, expect, it } from 'vitest';
import { CodeSchema, LocalDateSchema, MinuteSchema } from './common';

describe('LocalDateSchema', () => {
  it('accepts 2026-12-01', () => {
    expect(LocalDateSchema.safeParse('2026-12-01').success).toBe(true);
  });

  it('accepts the leap day 2028-02-29', () => {
    expect(LocalDateSchema.safeParse('2028-02-29').success).toBe(true);
  });

  it('rejects the non-existent date 2026-02-30', () => {
    expect(LocalDateSchema.safeParse('2026-02-30').success).toBe(false);
  });

  it('rejects the non-padded date 2026-1-1', () => {
    expect(LocalDateSchema.safeParse('2026-1-1').success).toBe(false);
  });

  it('rejects an empty string', () => {
    expect(LocalDateSchema.safeParse('').success).toBe(false);
  });
});

describe('MinuteSchema', () => {
  it('rejects 1440', () => {
    expect(MinuteSchema.safeParse(1440).success).toBe(false);
  });

  it('rejects -1', () => {
    expect(MinuteSchema.safeParse(-1).success).toBe(false);
  });
});

describe('CodeSchema', () => {
  it('accepts ROHLIK_SEZAM', () => {
    expect(CodeSchema.safeParse('ROHLIK_SEZAM').success).toBe(true);
  });

  it('rejects the lower-case rohlik', () => {
    expect(CodeSchema.safeParse('rohlik').success).toBe(false);
  });
});
