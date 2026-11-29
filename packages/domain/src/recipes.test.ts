import { describe, expect, it } from 'vitest';
import { kosileBook, kosileContext } from './kosile.fixture';
import {
  addQuantities,
  doughGramsPerPiece,
  explodeIntermediate,
  explodeProduct,
  materialCostHalers,
  productAllergens,
  RecipeBook,
  validateRecipeBook,
} from './recipes';

describe('recipe explosion', () => {
  it('explodes a product through one intermediate', () => {
    const result = explodeProduct(kosileBook, 'ROHLIK', 350);
    expect(result['MOUKA_T530']).toBeCloseTo(10011.92, 2);
  });

  it('explodes a product through a nested starter', () => {
    const result = explodeProduct(kosileBook, 'CHLEB_KONZUMNI', 1);
    expect(result['MOUKA_ZIT_T960']).toBeCloseTo(480.597, 3);
  });

  it('keeps direct ingredient lines', () => {
    expect(explodeProduct(kosileBook, 'CHLEB_KONZUMNI', 1)['SACEK']).toBe(1);
  });

  it('explodes an intermediate by output grams', () => {
    const result = explodeIntermediate(kosileBook, 'K_ZITNY_KVAS', 2000);
    expect(result['MOUKA_ZIT_T960']).toBe(1000);
    expect(result['VODA']).toBe(1000);
  });

  it('adds quantity maps', () => {
    expect(addQuantities({ A: 1, B: 2 }, { B: 3, C: 4 })).toEqual({ A: 1, B: 5, C: 4 });
  });

  it('keeps the cache usable after a zero-piece explosion', () => {
    expect(explodeProduct(kosileBook, 'ROHLIK', 0)).toEqual({});
    expect(explodeProduct(kosileBook, 'ROHLIK', 350)['MOUKA_T530']).toBeCloseTo(10011.92, 2);
  });

  it('throws a clear error on a cyclic book instead of overflowing the stack', () => {
    const book: RecipeBook = {
      ingredients: {},
      intermediates: {
        A: { id: 'A', code: 'A', name: 'A', kind: 'DOUGH', yieldG: 100, mixerResourceId: null, lines: [] },
        B: { id: 'B', code: 'B', name: 'B', kind: 'DOUGH', yieldG: 100, mixerResourceId: null, lines: [] },
      },
      products: { P: { id: 'P', lines: [{ type: 'INTERMEDIATE', id: 'A', quantity: 10 }] } },
    };
    book.intermediates.A.lines = [{ type: 'INTERMEDIATE', id: 'B', quantity: 10 }];
    book.intermediates.B.lines = [{ type: 'INTERMEDIATE', id: 'A', quantity: 10 }];
    expect(() => explodeProduct(book, 'P', 1)).toThrow(/cyklus/);
  });
});

describe('product allergens', () => {
  it('unions allergens from reachable ingredients', () => {
    expect(productAllergens(kosileBook, 'ROHLIK')).toEqual([1, 6]);
    expect(productAllergens(kosileBook, 'CROISSANT')).toEqual([1, 7]);
    expect(productAllergens(kosileBook, 'KOBLIHA')).toEqual([1, 3, 7]);
  });
});

describe('recipe validation', () => {
  it('accepts the Košile fixture', () => {
    expect(validateRecipeBook(kosileBook)).toEqual([]);
  });

  it('reports a cycle once', () => {
    const book: RecipeBook = {
      ingredients: {},
      intermediates: {
        A: { id: 'A', code: 'A', name: 'A', kind: 'DOUGH', yieldG: 100, mixerResourceId: null, lines: [] },
        B: { id: 'B', code: 'B', name: 'B', kind: 'DOUGH', yieldG: 100, mixerResourceId: null, lines: [] },
      },
      products: { P: { id: 'P', lines: [{ type: 'INTERMEDIATE', id: 'A', quantity: 10 }] } },
    };
    book.intermediates.A.lines = [{ type: 'INTERMEDIATE', id: 'B', quantity: 10 }];
    book.intermediates.B.lines = [{ type: 'INTERMEDIATE', id: 'A', quantity: 10 }];
    const errors = validateRecipeBook(book);
    expect(errors.filter((error) => error.includes('cyklus'))).toHaveLength(1);
  });

  it('reports an unknown component', () => {
    const book = {
      ingredients: {},
      intermediates: {},
      products: { P: { id: 'P', lines: [{ type: 'INGREDIENT' as const, id: 'NEZNAMY', quantity: 1 }] } },
    };
    const errors = validateRecipeBook(book);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('NEZNAMY');
  });

  it('measures nesting depth from the product root regardless of key order', () => {
    const book: RecipeBook = {
      ingredients: {},
      intermediates: {},
      products: { P: { id: 'P', lines: [{ type: 'INTERMEDIATE', id: 'A', quantity: 10 }] } },
    };
    book.intermediates.C = { id: 'C', code: 'C', name: 'C', kind: 'DOUGH', yieldG: 100, mixerResourceId: null, lines: [] };
    book.intermediates.B = {
      id: 'B',
      code: 'B',
      name: 'B',
      kind: 'DOUGH',
      yieldG: 100,
      mixerResourceId: null,
      lines: [{ type: 'INTERMEDIATE', id: 'C', quantity: 10 }],
    };
    book.intermediates.A = {
      id: 'A',
      code: 'A',
      name: 'A',
      kind: 'DOUGH',
      yieldG: 100,
      mixerResourceId: null,
      lines: [{ type: 'INTERMEDIATE', id: 'B', quantity: 10 }],
    };
    const errors = validateRecipeBook(book);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('C');
    expect(errors[0]).toContain('hluboko');
  });

  it('reports the deep chain even when the intermediate is reachable more shallowly elsewhere', () => {
    const book: RecipeBook = {
      ingredients: {},
      intermediates: {},
      products: {
        P1: { id: 'P1', lines: [{ type: 'INTERMEDIATE', id: 'A', quantity: 10 }] },
        P2: { id: 'P2', lines: [{ type: 'INTERMEDIATE', id: 'X', quantity: 10 }] },
      },
    };
    const empty = (id: string) => ({
      id,
      code: id,
      name: id,
      kind: 'DOUGH' as const,
      yieldG: 100,
      mixerResourceId: null,
      lines: [] as { type: 'INGREDIENT' | 'INTERMEDIATE'; id: string; quantity: number }[],
    });
    book.intermediates.A = { ...empty('A'), lines: [{ type: 'INTERMEDIATE', id: 'B', quantity: 10 }] };
    book.intermediates.B = { ...empty('B'), lines: [{ type: 'INTERMEDIATE', id: 'C', quantity: 10 }] };
    book.intermediates.X = { ...empty('X'), lines: [{ type: 'INTERMEDIATE', id: 'C', quantity: 10 }] };
    book.intermediates.C = empty('C');

    const errors = validateRecipeBook(book);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('C');
    expect(errors[0]).toContain('hluboko');
  });
});

describe('material cost', () => {
  it('computes the rohlík material cost within the expected range', () => {
    const cost = materialCostHalers(kosileBook, 'ROHLIK');
    expect(cost).toBeGreaterThan(40);
    expect(cost).toBeLessThan(55);
  });
});

describe('dough grams', () => {
  it('returns the dough of a product with its mixer', () => {
    expect(doughGramsPerPiece(kosileBook, 'ROHLIK')).toEqual([
      { intermediateId: 'T_BILE', mixerResourceId: 'MIX_SPIRAL', grams: 48 },
    ]);
    expect(kosileContext.products.find((product) => product.id === 'ROHLIK')).toBeDefined();
  });
});
