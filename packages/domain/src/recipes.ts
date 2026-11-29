export interface RecipeComponent {
  type: 'INGREDIENT' | 'INTERMEDIATE';
  id: string;
  quantity: number;
}

export interface IntermediateDef {
  id: string;
  code: string;
  name: string;
  kind: 'DOUGH' | 'FILLING' | 'TOPPING' | 'STARTER';
  yieldG: number;
  mixerResourceId: string | null;
  lines: RecipeComponent[];
}

export interface IngredientDef {
  id: string;
  code: string;
  name: string;
  unit: 'g' | 'ml' | 'pcs';
  packSize: number;
  packPriceHalers: number;
  allergens: number[];
  isPurchased: boolean;
}

export interface RecipeBook {
  ingredients: Record<string, IngredientDef>;
  intermediates: Record<string, IntermediateDef>;
  products: Record<string, { id: string; lines: RecipeComponent[] }>;
}

export interface RecipeLine {
  ownerId: string;
  line: RecipeComponent;
}

const MAX_DEPTH = 10;

export function splitLines(book: RecipeBook): RecipeLine[] {
  const lines: RecipeLine[] = [];
  for (const intermediate of Object.values(book.intermediates)) {
    for (const line of intermediate.lines) {
      lines.push({ ownerId: intermediate.id, line });
    }
  }
  for (const product of Object.values(book.products)) {
    for (const line of product.lines) {
      lines.push({ ownerId: product.id, line });
    }
  }
  return lines;
}

export function validateRecipeBook(book: RecipeBook): string[] {
  const errors: string[] = [];

  for (const line of splitLines(book)) {
    const unknown =
      line.line.type === 'INGREDIENT' ? !book.ingredients[line.line.id] : !book.intermediates[line.line.id];
    if (unknown) {
      errors.push(
        line.line.type === 'INGREDIENT'
          ? `Neznámá surovina ${line.line.id} v receptu ${line.ownerId}.`
          : `Neznámý polotovar ${line.line.id} v receptu ${line.ownerId}.`,
      );
    }
    if (line.line.quantity <= 0) {
      errors.push(`Položka receptu ${line.ownerId} obsahuje neplatné množství.`);
    }
  }

  for (const intermediate of Object.values(book.intermediates)) {
    if (intermediate.yieldG <= 0) {
      errors.push(`Polotovar ${intermediate.id} má neplatný výtěžek.`);
    }
  }

  for (const product of Object.values(book.products)) {
    if (product.lines.length === 0) {
      errors.push(`Výrobek ${product.id} nemá žádné položky receptu.`);
    }
  }

  const reportedCycles = new Set<string>();
  const state = new Map<string, number>();

  const visit = (id: string): void => {
    const intermediate = book.intermediates[id];
    if (!intermediate) {
      return;
    }
    const current = state.get(id) ?? 0;
    if (current === 1) {
      if (!reportedCycles.has(id)) {
        reportedCycles.add(id);
        errors.push(`Polotovar ${id} obsahuje cyklus.`);
      }
      return;
    }
    if (current === 2) {
      return;
    }
    state.set(id, 1);
    for (const line of intermediate.lines) {
      if (line.type === 'INTERMEDIATE') {
        visit(line.id);
      }
    }
    state.set(id, 2);
  };

  for (const id of Object.keys(book.intermediates)) {
    visit(id);
  }

  const depths = computeDepthsFromProducts(book);
  for (const [id, depth] of depths) {
    if (depth > 2) {
      errors.push(`Polotovar ${id} je zanořený příliš hluboko.`);
    }
  }

  return errors;
}

function computeDepthsFromProducts(book: RecipeBook): Map<string, number> {
  const deepest = new Map<string, number>();

  const walk = (id: string, depth: number, path: Set<string>): void => {
    if (depth > MAX_DEPTH || path.has(id)) {
      return;
    }
    const known = deepest.get(id);
    if (known !== undefined && known >= depth) {
      return;
    }
    deepest.set(id, depth);
    const intermediate = book.intermediates[id];
    if (!intermediate) {
      return;
    }
    path.add(id);
    for (const line of intermediate.lines) {
      if (line.type === 'INTERMEDIATE') {
        walk(line.id, depth + 1, path);
      }
    }
    path.delete(id);
  };

  for (const product of Object.values(book.products)) {
    for (const line of product.lines) {
      if (line.type === 'INTERMEDIATE') {
        walk(line.id, 1, new Set<string>());
      }
    }
  }

  return deepest;
}

function mergeInto(target: Record<string, number>, source: Record<string, number>): void {
  for (const [id, quantity] of Object.entries(source)) {
    target[id] = (target[id] ?? 0) + quantity;
  }
}

export function addQuantities(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const result: Record<string, number> = { ...a };
  mergeInto(result, b);
  return result;
}

const granulatedCache = new WeakMap<RecipeBook, Map<string, Record<string, number>>>();

function explodeIntermediatePerGram(book: RecipeBook, intermediateId: string, depth: number): Record<string, number> {
  if (depth > MAX_DEPTH) {
    throw new Error(`Recept polotovaru ${intermediateId} obsahuje cyklus.`);
  }
  const cache = granulatedCache.get(book);
  const cached = cache?.get(intermediateId);
  if (cached) {
    return cached;
  }

  const intermediate = book.intermediates[intermediateId];
  if (!intermediate) {
    return {};
  }
  const factor = 1 / intermediate.yieldG;
  const result: Record<string, number> = {};
  for (const line of intermediate.lines) {
    const quantity = line.quantity * factor;
    if (line.type === 'INGREDIENT') {
      result[line.id] = (result[line.id] ?? 0) + quantity;
    } else {
      const child = explodeIntermediatePerGram(book, line.id, depth + 1);
      for (const [id, childQuantity] of Object.entries(child)) {
        result[id] = (result[id] ?? 0) + childQuantity * quantity;
      }
    }
  }

  if (cache) {
    cache.set(intermediateId, result);
  } else {
    granulatedCache.set(book, new Map([[intermediateId, result]]));
  }
  return result;
}

export function explodeIntermediate(book: RecipeBook, intermediateId: string, grams: number): Record<string, number> {
  if (!(grams > 0)) {
    return {};
  }
  const perGram = explodeIntermediatePerGram(book, intermediateId, 1);
  const result: Record<string, number> = {};
  for (const [id, quantity] of Object.entries(perGram)) {
    result[id] = quantity * grams;
  }
  return result;
}

export function explodeProduct(book: RecipeBook, productId: string, pieces: number): Record<string, number> {
  if (!(pieces > 0)) {
    return {};
  }
  const product = book.products[productId];
  if (!product) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const line of product.lines) {
    const quantity = line.quantity * pieces;
    if (line.type === 'INGREDIENT') {
      result[line.id] = (result[line.id] ?? 0) + quantity;
    } else {
      mergeInto(result, explodeIntermediate(book, line.id, quantity));
    }
  }
  return result;
}

function collectAllergens(book: RecipeBook, id: string, depth: number, out: Set<number>): void {
  if (depth > MAX_DEPTH) {
    return;
  }
  const intermediate = book.intermediates[id];
  if (!intermediate) {
    return;
  }
  for (const line of intermediate.lines) {
    if (line.type === 'INGREDIENT') {
      const ingredient = book.ingredients[line.id];
      if (ingredient) {
        for (const code of ingredient.allergens) {
          out.add(code);
        }
      }
    } else {
      collectAllergens(book, line.id, depth + 1, out);
    }
  }
}

export function productAllergens(book: RecipeBook, productId: string): number[] {
  const product = book.products[productId];
  if (!product) {
    return [];
  }
  const out = new Set<number>();
  for (const line of product.lines) {
    if (line.type === 'INGREDIENT') {
      const ingredient = book.ingredients[line.id];
      if (ingredient) {
        for (const code of ingredient.allergens) {
          out.add(code);
        }
      }
    } else {
      collectAllergens(book, line.id, 1, out);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export function materialCostHalers(book: RecipeBook, productId: string): number {
  const explosion = explodeProduct(book, productId, 1);
  let total = 0;
  for (const [ingredientId, quantity] of Object.entries(explosion)) {
    const ingredient = book.ingredients[ingredientId];
    if (!ingredient) {
      continue;
    }
    total += (quantity * ingredient.packPriceHalers) / ingredient.packSize;
  }
  return total;
}

export function doughGramsPerPiece(
  book: RecipeBook,
  productId: string,
): { intermediateId: string; mixerResourceId: string; grams: number }[] {
  const product = book.products[productId];
  if (!product) {
    return [];
  }
  const result: { intermediateId: string; mixerResourceId: string; grams: number }[] = [];
  for (const line of product.lines) {
    if (line.type !== 'INTERMEDIATE') {
      continue;
    }
    const intermediate = book.intermediates[line.id];
    if (intermediate && intermediate.mixerResourceId) {
      result.push({
        intermediateId: intermediate.id,
        mixerResourceId: intermediate.mixerResourceId,
        grams: line.quantity,
      });
    }
  }
  return result;
}
