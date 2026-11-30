import { describe, expect, it } from 'vitest';
import { kosileBook, kosileContext } from './kosile.fixture';
import { packWave } from './packing';
import type { DayPlan, PlanItem } from './planning';
import type { RecipeBook } from './recipes';
import { buildTimeline } from './timeline';

const items: PlanItem[] = [
  { productId: 'ROHLIK', waveId: 'RANNI', reserved: 0, walkin: 350, safety: 0, fillup: 0, planned: 350, frozen: false },
  { productId: 'HOUSKA', waveId: 'RANNI', reserved: 0, walkin: 120, safety: 0, fillup: 0, planned: 120, frozen: false },
];

const plan: DayPlan = {
  date: '2026-12-01',
  items,
  loadsByWave: { RANNI: packWave(kosileContext, { ROHLIK: 350, HOUSKA: 120 }) },
  ovenUsage: [],
  labor: { usedMinutes: 0, availableMinutes: 969 },
  warnings: [],
};

const prepItem: PlanItem = {
  productId: 'CROISSANT',
  waveId: 'RANNI',
  reserved: 0,
  walkin: 60,
  safety: 0,
  fillup: 0,
  planned: 60,
  frozen: false,
};

describe('buildTimeline', () => {
  const { tasks } = buildTimeline(kosileContext, kosileBook, { T_BILE: 'Těsto bílé (rohlíkové)' }, plan, [prepItem]);

  it('schedules the rotary loads sequentially', () => {
    const bakes = tasks.filter((task) => task.kind === 'BAKE').sort((a, b) => a.key.localeCompare(b.key));
    expect(bakes).toHaveLength(2);
    expect(bakes[0].key).toBe('BAKE:RANNI:OVEN_ROT:1');
    expect(bakes[0].startMinute).toBe(255);
    expect(bakes[0].endMinute).toBe(280);
    expect(bakes[1].key).toBe('BAKE:RANNI:OVEN_ROT:2');
    expect(bakes[1].startMinute).toBe(280);
    expect(bakes[1].endMinute).toBe(305);
  });

  it('schedules the dough batches of the wave', () => {
    const mixes = tasks.filter((task) => task.kind === 'MIX');
    expect(mixes).toHaveLength(1);
    expect(mixes[0].key).toBe('MIX:RANNI:T_BILE:1');
    expect(mixes[0].startMinute).toBe(210);
    expect(mixes[0].endMinute).toBe(230);
    expect(mixes[0].title).toContain('1/1');
    expect(mixes[0].title).toContain('24,12 kg');
  });

  it('schedules the next-day prep task', () => {
    const prep = tasks.filter((task) => task.kind === 'PREP');
    expect(prep).toHaveLength(1);
    expect(prep[0].key).toBe('PREP:CROISSANT');
    expect(prep[0].startMinute).toBe(750);
    expect(prep[0].endMinute).toBe(802);
    expect(prep[0].title).toBe('Příprava na zítřek: Croissant máslový 60 ks');
  });

  it('sorts tasks by start minute', () => {
    const starts = tasks.map((task) => task.startMinute);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
  });

  it('uses the intermediate code in the MIX key when the id differs from the code', () => {
    const book: RecipeBook = {
      ingredients: kosileBook.ingredients,
      intermediates: {},
      products: {},
    };
    const id = 'db-uuid-t-ble';
    book.intermediates[id] = { ...kosileBook.intermediates.T_BILE, id };
    for (const [productId, product] of Object.entries(kosileBook.products)) {
      book.products[productId] = {
        id: product.id,
        lines: product.lines.map((line) =>
          line.type === 'INTERMEDIATE' && line.id === 'T_BILE' ? { ...line, id } : { ...line },
        ),
      };
    }
    const result = buildTimeline(kosileContext, book, {}, plan, []);
    const mix = result.tasks.find((task) => task.kind === 'MIX')!;
    expect(mix.key).toBe('MIX:RANNI:T_BILE:1');
    expect(mix.title).toContain('Těsto bílé (rohlíkové)');
  });

  it('names the oven in the bake detail', () => {
    const bake = tasks.find((task) => task.key === 'BAKE:RANNI:OVEN_ROT:1')!;
    expect(bake.detail.startsWith('Rotační pec: ')).toBe(true);
  });
});

function planFor(quantities: Record<string, Record<string, number>>): DayPlan {
  const planItems: PlanItem[] = [];
  const loadsByWave: DayPlan['loadsByWave'] = {};
  for (const [waveId, perProduct] of Object.entries(quantities)) {
    for (const [productId, planned] of Object.entries(perProduct)) {
      planItems.push({ productId, waveId, reserved: 0, walkin: planned, safety: 0, fillup: 0, planned, frozen: false });
    }
    loadsByWave[waveId] = packWave(kosileContext, perProduct);
  }
  return { date: '2026-12-01', items: planItems, loadsByWave, ovenUsage: [], labor: { usedMinutes: 0, availableMinutes: 969 }, warnings: [] };
}

describe('buildTimeline scheduling rules (B6.7)', () => {
  it('runs a mixer continuously across waves without overlapping batches', () => {
    const { tasks } = buildTimeline(kosileContext, kosileBook, {}, planFor({ RANNI: { ROHLIK: 350 }, DOPOLEDNI: { ROHLIK: 300 } }), []);
    const spiral = tasks
      .filter((task) => task.kind === 'MIX' && task.resourceId === 'MIX_SPIRAL')
      .sort((a, b) => a.startMinute - b.startMinute);
    expect(spiral.map((task) => task.key)).toEqual(['MIX:RANNI:T_BILE:1', 'MIX:DOPOLEDNI:T_BILE:1']);
    expect(spiral[0].startMinute).toBe(210);
    expect(spiral[1].startMinute).toBe(255);
    for (let i = 1; i < spiral.length; i += 1) {
      expect(spiral[i].startMinute).toBeGreaterThanOrEqual(spiral[i - 1].endMinute);
    }
  });

  it('mixes the doughs in the order the ovens need them and lets a load wait for its dough', () => {
    const { tasks } = buildTimeline(
      kosileContext,
      kosileBook,
      {},
      planFor({ RANNI: { CHLEB_KONZUMNI: 80, ROHLIK: 1400 } }),
      [],
    );
    const mixes = tasks.filter((task) => task.kind === 'MIX' && task.resourceId === 'MIX_SPIRAL');
    const konzumni = mixes.filter((task) => task.key.startsWith('MIX:RANNI:T_KONZUMNI:'));
    const bile = mixes.filter((task) => task.key.startsWith('MIX:RANNI:T_BILE:'));
    expect(konzumni).toHaveLength(3);
    expect(bile).toHaveLength(2);
    const bileReady = Math.max(...bile.map((task) => task.endMinute));
    expect(Math.min(...bile.map((task) => task.startMinute))).toBe(Math.max(...konzumni.map((task) => task.endMinute)));
    const firstRotary = tasks.find((task) => task.key === 'BAKE:RANNI:OVEN_ROT:1')!;
    expect(firstRotary.startMinute).toBe(bileReady);
    const firstDeck = tasks.find((task) => task.key === 'BAKE:RANNI:OVEN_DECK:1')!;
    expect(firstDeck.startMinute).toBe(Math.max(...konzumni.map((task) => task.endMinute)));
  });

  it('reports at most one understandable warning per wave and oven', () => {
    const { warnings } = buildTimeline(
      kosileContext,
      kosileBook,
      {},
      planFor({ RANNI: { CHLEB_KONZUMNI: 80, ROHLIK: 1400 } }),
      [],
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0].code).toBe('OVEN_LATE');
    expect(warnings[0].message).toContain('Rotační pec: vlna Ranní bude upečená až v');
    expect(warnings[0].message).toContain('má být hotová v 6:45');
    expect(warnings[0].message).toContain('čeká na zadělání těsta');
  });

  it('has no warnings for a plan that fits', () => {
    const { warnings } = buildTimeline(kosileContext, kosileBook, {}, planFor({ RANNI: { ROHLIK: 350, HOUSKA: 120, CHLEB_KONZUMNI: 60 } }), []);
    expect(warnings).toEqual([]);
  });

  it('numbers loads per bake program while keys stay per oven', () => {
    const { tasks } = buildTimeline(kosileContext, kosileBook, {}, planFor({ RANNI: { CHLEB_KONZUMNI: 70, BAGETA_SVETLA: 20 } }), []);
    const deck = tasks.filter((task) => task.kind === 'BAKE' && task.resourceId === 'OVEN_DECK').sort((a, b) => a.key.localeCompare(b.key));
    expect(deck.map((task) => [task.key, task.title])).toEqual([
      ['BAKE:RANNI:OVEN_DECK:1', 'Chléb – sázka 1'],
      ['BAKE:RANNI:OVEN_DECK:2', 'Bagety – sázka 1'],
    ]);
  });
});
