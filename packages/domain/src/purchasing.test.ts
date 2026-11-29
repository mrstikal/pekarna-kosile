import { describe, expect, it } from 'vitest';
import { explainOrderLine, OrderLineProposal, orderCsv, OrderIngredient, proposeOrder } from './purchasing';

const flour: OrderIngredient = {
  id: 'flour',
  code: 'MOUKA_T530',
  name: 'Mouka pšeničná hladká světlá T530',
  unit: 'g',
  packSize: 25000,
  packPriceHalers: 28750,
  minOrderPacks: 1,
  safetyStock: 5000,
  isPurchased: true,
};

describe('proposeOrder', () => {
  it('computes the flour line from need, stock and safety stock', () => {
    const lines = proposeOrder({
      ingredients: [flour],
      need: { flour: 62400 },
      pending: {},
      incoming: {},
      stockNow: { flour: 14100 },
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      ingredientId: 'flour',
      needQty: 62400,
      projectedStock: 14100,
      safetyStock: 5000,
      requiredQty: 53300,
      packs: 3,
      quantity: 75000,
      lineTotalHalers: 86250,
    });
    expect(explainOrderLine(lines[0], 'g')).toBe(
      'Potřeba 62,4 kg + pojistná zásoba 5 kg − očekávaný stav 14,1 kg = 53,3 kg → 3 × 25 kg',
    );
  });

  it('skips an ingredient whose projected stock covers the need', () => {
    const lines = proposeOrder({
      ingredients: [flour],
      need: { flour: 1000 },
      pending: {},
      incoming: {},
      stockNow: { flour: 7000 },
    });
    expect(lines).toEqual([]);
  });

  it('skips a non-purchased ingredient', () => {
    const lines = proposeOrder({
      ingredients: [{ ...flour, isPurchased: false }],
      need: { flour: 62400 },
      pending: {},
      incoming: {},
      stockNow: {},
    });
    expect(lines).toEqual([]);
  });

  it('honours minOrderPacks', () => {
    const lines = proposeOrder({
      ingredients: [{ ...flour, minOrderPacks: 2 }],
      need: { flour: 100 },
      pending: {},
      incoming: {},
      stockNow: {},
    });
    expect(lines[0].packs).toBe(2);
    expect(lines[0].quantity).toBe(50000);
  });

  it('sorts deterministically by code point', () => {
    const lines = proposeOrder({
      ingredients: [
        { ...flour, id: 'underscore', code: 'A_B' },
        { ...flour, id: 'plain', code: 'AB' },
      ],
      need: { underscore: 100, plain: 100 },
      pending: {},
      incoming: {},
      stockNow: {},
    });
    expect(lines.map((line) => line.ingredientId)).toEqual(['plain', 'underscore']);
  });
});

describe('orderCsv', () => {
  it('starts with the BOM and the B9.3 header', () => {
    const line: OrderLineProposal & { code: string; name: string; unit: string } = {
      ingredientId: 'flour',
      needQty: 62400,
      projectedStock: 14100,
      safetyStock: 5000,
      requiredQty: 53300,
      packs: 3,
      packSize: 25000,
      quantity: 75000,
      packPriceHalers: 28750,
      lineTotalHalers: 86250,
      code: 'MOUKA_T530',
      name: 'Mouka pšeničná hladká světlá T530',
      unit: 'g',
    };
    const csv = orderCsv([line]);
    expect(csv.startsWith('\uFEFFkod;nazev;mnozstvi;jednotka;baleni;pocet_baleni;cena_baleni_kc;cena_celkem_kc')).toBe(
      true,
    );
    expect(csv).toContain('287,50');
    expect(csv).toContain('862,50');
  });

  it('quotes a field that contains the separator', () => {
    const csv = orderCsv([
      {
        ingredientId: 'flour',
        needQty: 1,
        projectedStock: 0,
        safetyStock: 0,
        requiredQty: 1,
        packs: 1,
        packSize: 1,
        quantity: 1,
        packPriceHalers: 100,
        lineTotalHalers: 100,
        code: 'MOUKA_T530',
        name: 'Mouka; světlá "extra"',
        unit: 'g',
      },
    ]);
    expect(csv).toContain('"Mouka; světlá ""extra"""');
  });
});
