import { formatQuantity } from './czech';

export interface OrderIngredient {
  id: string;
  code: string;
  name: string;
  unit: 'g' | 'ml' | 'pcs';
  packSize: number;
  packPriceHalers: number;
  minOrderPacks: number;
  safetyStock: number;
  isPurchased: boolean;
}

export interface OrderLineProposal {
  ingredientId: string;
  needQty: number;
  projectedStock: number;
  safetyStock: number;
  requiredQty: number;
  packs: number;
  packSize: number;
  quantity: number;
  packPriceHalers: number;
  lineTotalHalers: number;
}

export function proposeOrder(input: {
  ingredients: OrderIngredient[];
  need: Record<string, number>;
  pending: Record<string, number>;
  incoming: Record<string, number>;
  stockNow: Record<string, number>;
}): OrderLineProposal[] {
  const lines: OrderLineProposal[] = [];
  const codeById = new Map<string, string>();

  for (const ingredient of input.ingredients) {
    codeById.set(ingredient.id, ingredient.code);
    if (!ingredient.isPurchased) {
      continue;
    }

    const needQty = input.need[ingredient.id] ?? 0;
    const pending = input.pending[ingredient.id] ?? 0;
    const incoming = input.incoming[ingredient.id] ?? 0;
    const stockNow = input.stockNow[ingredient.id] ?? 0;
    const projectedStock = stockNow - pending + incoming;
    const requiredQty = needQty + ingredient.safetyStock - projectedStock;
    const packs = requiredQty > 0 ? Math.max(ingredient.minOrderPacks, Math.ceil(requiredQty / ingredient.packSize)) : 0;
    if (packs <= 0) {
      continue;
    }

    lines.push({
      ingredientId: ingredient.id,
      needQty,
      projectedStock,
      safetyStock: ingredient.safetyStock,
      requiredQty,
      packs,
      packSize: ingredient.packSize,
      quantity: packs * ingredient.packSize,
      packPriceHalers: ingredient.packPriceHalers,
      lineTotalHalers: packs * ingredient.packPriceHalers,
    });
  }

  return lines.sort((a, b) => {
    const codeA = codeById.get(a.ingredientId) ?? '';
    const codeB = codeById.get(b.ingredientId) ?? '';
    if (codeA === codeB) {
      return 0;
    }
    return codeA < codeB ? -1 : 1;
  });
}

export function explainOrderLine(line: OrderLineProposal, unit: 'g' | 'ml' | 'pcs'): string {
  return (
    `Potřeba ${formatQuantity(line.needQty, unit)}` +
    ` + pojistná zásoba ${formatQuantity(line.safetyStock, unit)}` +
    ` − očekávaný stav ${formatQuantity(line.projectedStock, unit)}` +
    ` = ${formatQuantity(line.requiredQty, unit)}` +
    ` → ${line.packs} × ${formatQuantity(line.packSize, unit)}`
  );
}

const CSV_HEADER = 'kod;nazev;mnozstvi;jednotka;baleni;pocet_baleni;cena_baleni_kc;cena_celkem_kc';

function formatKc(halers: number): string {
  return (halers / 100).toFixed(2).replace('.', ',');
}

function csvField(value: string): string {
  if (/[;"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function orderCsv(
  lines: (OrderLineProposal & { code: string; name: string; unit: string })[],
): string {
  const rows = lines.map((line) =>
    [
      line.code,
      line.name,
      String(line.quantity),
      line.unit,
      String(line.packSize),
      String(line.packs),
      formatKc(line.packPriceHalers),
      formatKc(line.lineTotalHalers),
    ]
      .map(csvField)
      .join(';'),
  );
  return `\uFEFF${[CSV_HEADER, ...rows].join('\n')}`;
}
