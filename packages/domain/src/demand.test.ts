import { describe, expect, it } from 'vitest';
import { adjustedWalkin, forecastWalkin, Observation, splitLargestRemainder, walkinSold } from './demand';
import { kosileContext } from './kosile.fixture';

function product(id: string) {
  return kosileContext.products.find((item) => item.id === id)!;
}

function observation(overrides: Partial<Observation> & { date: string }): Observation {
  return {
    productId: 'ROHLIK',
    planned: 0,
    pickedUp: 0,
    leftover: 0,
    soldOutMinute: null,
    ...overrides,
  };
}

describe('splitLargestRemainder', () => {
  it('splits with the extra piece going to the lowest order', () => {
    expect(
      splitLargestRemainder(10, [
        { key: 'RANNI', weight: 1, order: 1 },
        { key: 'DOPOLEDNI', weight: 1, order: 2 },
        { key: 'POLEDNI', weight: 1, order: 3 },
      ]),
    ).toEqual({ RANNI: 4, DOPOLEDNI: 3, POLEDNI: 3 });
  });
});

describe('walk-in forecast', () => {
  it('uses the owner defaults on a cold start', () => {
    const result = forecastWalkin({
      date: '2026-12-01',
      product: product('ROHLIK'),
      waves: kosileContext.waves,
      observations: [
        observation({ date: '2026-11-24', planned: 300, pickedUp: 100 }),
        observation({ date: '2026-11-17', planned: 300, pickedUp: 100 }),
        observation({ date: '2026-11-10', planned: 300, pickedUp: 100 }),
      ],
      defaults: [
        { weekday: 2, waveId: 'RANNI', quantity: 175 },
        { weekday: 2, waveId: 'DOPOLEDNI', quantity: 75 },
        { weekday: 2, waveId: 'POLEDNI', quantity: 100 },
      ],
      openingMinute: 420,
      closingMinute: 900,
    });
    expect(result).toEqual({ RANNI: 175, DOPOLEDNI: 75, POLEDNI: 100 });
  });

  it('averages four observations without sold-out adjustment', () => {
    const result = forecastWalkin({
      date: '2026-12-01',
      product: product('ROHLIK'),
      waves: kosileContext.waves,
      observations: [
        observation({ date: '2026-11-24', planned: 400, pickedUp: 100 }),
        observation({ date: '2026-11-17', planned: 420, pickedUp: 100 }),
        observation({ date: '2026-11-10', planned: 440, pickedUp: 100 }),
        observation({ date: '2026-11-03', planned: 460, pickedUp: 100 }),
      ],
      defaults: [
        { weekday: 2, waveId: 'RANNI', quantity: 175 },
        { weekday: 2, waveId: 'DOPOLEDNI', quantity: 75 },
        { weekday: 2, waveId: 'POLEDNI', quantity: 100 },
      ],
      openingMinute: 420,
      closingMinute: 900,
    });
    expect(Object.values(result).reduce((total, quantity) => total + quantity, 0)).toBe(330);
  });

  it('adjusts a sold-out day upwards', () => {
    const day = observation({ date: '2026-11-24', planned: 400, pickedUp: 100, leftover: 0, soldOutMinute: 780 });
    expect(walkinSold(day)).toBe(300);
    expect(adjustedWalkin(day, 420, 900)).toBe(390);
  });

  it('puts the whole total into the latest wave when all defaults are zero', () => {
    const result = forecastWalkin({
      date: '2026-12-01',
      product: product('ROHLIK'),
      waves: kosileContext.waves,
      observations: [
        observation({ date: '2026-11-24', planned: 400, pickedUp: 100 }),
        observation({ date: '2026-11-17', planned: 420, pickedUp: 100 }),
        observation({ date: '2026-11-10', planned: 440, pickedUp: 100 }),
        observation({ date: '2026-11-03', planned: 460, pickedUp: 100 }),
      ],
      defaults: [],
      openingMinute: 420,
      closingMinute: 900,
    });
    expect(result).toEqual({ RANNI: 0, DOPOLEDNI: 0, POLEDNI: 330 });
  });
});
