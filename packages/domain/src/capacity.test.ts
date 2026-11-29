import { describe, expect, it } from 'vitest';
import { isInSeason, isProducedOn, laborMinutesAvailable, ovenMinutesAvailable, prepFeasible } from './capacity';
import { kosileContext } from './kosile.fixture';

function wave(id: string) {
  return kosileContext.waves.find((item) => item.id === id)!;
}

function resource(id: string) {
  return kosileContext.resources.find((item) => item.id === id)!;
}

function product(id: string) {
  return kosileContext.products.find((item) => item.id === id)!;
}

describe('oven capacity', () => {
  it('computes available minutes per wave', () => {
    expect(ovenMinutesAvailable(wave('RANNI'), resource('OVEN_ROT'))).toBe(105);
    expect(ovenMinutesAvailable(wave('DOPOLEDNI'), resource('OVEN_ROT'))).toBe(84);
    expect(ovenMinutesAvailable(wave('POLEDNI'), resource('OVEN_ROT'))).toBe(136);
  });
});

describe('labor capacity', () => {
  it('computes available minutes per day', () => {
    expect(laborMinutesAvailable('2026-12-01', kosileContext)).toBe(969);
    expect(laborMinutesAvailable('2026-12-05', kosileContext)).toBe(765);
    expect(laborMinutesAvailable('2026-12-06', kosileContext)).toBe(0);
  });
});

describe('prep feasibility', () => {
  it('rejects a Monday and accepts a Tuesday', () => {
    expect(prepFeasible('2026-12-07', kosileContext)).toBe(false);
    expect(prepFeasible('2026-12-01', kosileContext)).toBe(true);
  });

  it('rejects the day after a holiday', () => {
    expect(prepFeasible('2026-10-29', kosileContext)).toBe(false);
  });

  it('accepts a Saturday after a Friday shift', () => {
    expect(prepFeasible('2026-12-05', kosileContext)).toBe(true);
  });
});

describe('season', () => {
  it('checks seasons including the wrap over New Year', () => {
    expect(isInSeason('2026-12-20', '11-15', '12-23')).toBe(true);
    expect(isInSeason('2026-12-24', '11-15', '12-23')).toBe(false);
    expect(isInSeason('2027-01-05', '12-20', '01-10')).toBe(true);
    expect(isInSeason('2026-06-01', null, null)).toBe(true);
  });
});

describe('isProducedOn', () => {
  it('rejects a prep product before a closed day', () => {
    expect(isProducedOn(product('CHLEB_KOSILE'), '2026-12-07', kosileContext)).toEqual({
      produced: false,
      reason: 'PREP_NOT_POSSIBLE',
    });
  });

  it('rejects a closed day', () => {
    expect(isProducedOn(product('ROHLIK'), '2026-12-06', kosileContext)).toEqual({
      produced: false,
      reason: 'DAY_CLOSED',
    });
  });

  it('accepts a normal open day', () => {
    expect(isProducedOn(product('ROHLIK'), '2026-12-01', kosileContext)).toEqual({ produced: true, reason: null });
  });
});
