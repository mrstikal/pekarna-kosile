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
});
