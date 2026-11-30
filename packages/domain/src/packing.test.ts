import { describe, expect, it } from 'vitest';
import { kosileContext } from './kosile.fixture';
import { ovenUsage, packWave, waveFits } from './packing';
import type { PlanContext } from './types';

function wave(id: string) {
  return kosileContext.waves.find((item) => item.id === id)!;
}

describe('packWave', () => {
  it('packs rolls into rotary loads', () => {
    const loads = packWave(kosileContext, { ROHLIK: 350, HOUSKA: 120 });
    expect(loads).toHaveLength(2);
    expect(loads[0].programId).toBe('P_ROT_BILE');
    expect(loads[0].resourceId).toBe('OVEN_ROT');
    expect(loads[0].usedUnits).toBe(16);
    expect(loads[1].usedUnits).toBe(5);
    expect(loads[0].entries[0]).toEqual({ productId: 'ROHLIK', units: 16, pieces: 350 });
    expect(loads[1].entries[0]).toEqual({ productId: 'HOUSKA', units: 5, pieces: 120 });
  });

  it('packs bread and baguettes into separate deck loads', () => {
    const loads = packWave(kosileContext, { CHLEB_KONZUMNI: 70, BAGETA_SVETLA: 20 });
    expect(loads).toHaveLength(2);
    expect(loads[0].programId).toBe('P_DECK_CHLEB');
    expect(loads[0].usedUnits).toBe(70);
    expect(loads[1].programId).toBe('P_DECK_BAGETA');
    expect(loads[1].usedUnits).toBe(10);

    const usage = ovenUsage(kosileContext, wave('RANNI'), loads);
    const deck = usage.find((item) => item.resourceId === 'OVEN_DECK')!;
    expect(deck.usedMinutes).toBe(80);
  });

  it('skips a product with a non-positive piecesPerUnit instead of looping forever', () => {
    const broken: PlanContext = {
      ...kosileContext,
      products: [
        { ...kosileContext.products[0], id: 'BROKEN', code: 'BROKEN', programId: 'P_ROT_BILE', piecesPerUnit: 0 },
      ],
    };
    expect(packWave(broken, { BROKEN: 10 })).toEqual([]);
  });

  it('marks a wave with a zero-capacity oven as not fitting', () => {
    const zero: PlanContext = {
      ...kosileContext,
      resources: kosileContext.resources.map((resource) =>
        resource.id === 'OVEN_ROT' ? { ...resource, capacityUnits: 0 } : resource,
      ),
    };
    const loads = packWave(zero, { ROHLIK: 10 });
    expect(loads).toHaveLength(1);
    expect(waveFits(zero, wave('RANNI'), loads)).toBe(false);
  });
});

describe('waveFits', () => {
  it('rejects a wave whose rotary usage exceeds the available minutes', () => {
    const loads = packWave(kosileContext, { ROHLIK: 1600 });
    expect(waveFits(kosileContext, wave('RANNI'), loads)).toBe(false);
  });

  it('accepts a wave that fits', () => {
    const loads = packWave(kosileContext, { ROHLIK: 350, HOUSKA: 120 });
    expect(waveFits(kosileContext, wave('RANNI'), loads)).toBe(true);
  });
});
