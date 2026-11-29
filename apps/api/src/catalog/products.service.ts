import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ProductDto, ProductInput, PublicProductDto } from '@bakery/contracts';
import { materialCostHalers, productAllergens, roundHalfUp, validateRecipeBook } from '@bakery/domain';
import type { RecipeBook } from '@bakery/domain';
import type { Db } from '@bakery/db';
import {
  bakePrograms,
  ingredients,
  intermediates,
  productDefaults,
  productPriceHistory,
  productWaves,
  products,
  recipeLines,
  waves,
} from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';
import { RecipeBookService } from './recipe-book.service';

type ProductRow = typeof products.$inferSelect;

function pgConstraint(error: unknown): string | undefined {
  const holder = error as { cause?: { code?: unknown; constraint?: unknown }; code?: unknown; constraint?: unknown };
  if (holder.cause?.code === '23505' && typeof holder.cause.constraint === 'string') {
    return holder.cause.constraint;
  }
  if (holder.code === '23505' && typeof holder.constraint === 'string') {
    return holder.constraint;
  }
  return undefined;
}

@Injectable()
export class ProductsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly recipeBook: RecipeBookService,
  ) {}

  private async requireProduct(tenantId: string, id: string): Promise<ProductRow> {
    const rows = await this.db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.id, id)))
      .limit(1);
    if (!rows[0]) {
      throw AppError.notFound('Výrobek');
    }
    return rows[0];
  }

  private async assertCodeFree(tenantId: string, code: string, excludeId?: string): Promise<void> {
    const rows = await this.db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.code, code)))
      .limit(1);
    if (rows[0] && rows[0].id !== excludeId) {
      throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
    }
  }

  private async validateReferences(tenantId: string, input: ProductInput): Promise<void> {
    const programRows = await this.db
      .select({ id: bakePrograms.id })
      .from(bakePrograms)
      .where(and(eq(bakePrograms.tenantId, tenantId), eq(bakePrograms.id, input.bakeProgramId)))
      .limit(1);
    if (!programRows[0]) {
      throw AppError.validation([
        { path: 'bakeProgramId', message: 'Vybraný program pečení nebyl nalezen.' },
      ]);
    }

    const waveRows = await this.db
      .select({ id: waves.id })
      .from(waves)
      .where(and(eq(waves.tenantId, tenantId), inArray(waves.id, input.waveIds)));
    const waveIds = new Set(waveRows.map((row) => row.id));
    if (waveIds.size !== new Set(input.waveIds).size) {
      throw AppError.validation([{ path: 'waveIds', message: 'Vybraná vlna nebyla nalezena.' }]);
    }

    for (const item of input.defaults) {
      if (!waveIds.has(item.waveId)) {
        throw AppError.validation([
          { path: 'defaults', message: 'Výchozí množství musí odpovídat vlnám výrobku.' },
        ]);
      }
    }

    for (const line of input.lines) {
      if (line.componentType === 'INGREDIENT') {
        const rows = await this.db
          .select({ id: ingredients.id })
          .from(ingredients)
          .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, line.componentId)))
          .limit(1);
        if (!rows[0]) {
          throw AppError.validation([{ path: 'lines', message: 'Vybraná surovina nebyla nalezena.' }]);
        }
      } else {
        const rows = await this.db
          .select({ id: intermediates.id })
          .from(intermediates)
          .where(and(eq(intermediates.tenantId, tenantId), eq(intermediates.id, line.componentId)))
          .limit(1);
        if (!rows[0]) {
          throw AppError.validation([{ path: 'lines', message: 'Vybraný polotovar nebyl nalezen.' }]);
        }
      }
    }
  }

  private async replaceRelations(
    tx: Parameters<Parameters<Db['transaction']>[0]>[0],
    tenantId: string,
    productId: string,
    input: ProductInput,
  ): Promise<void> {
    await tx
      .delete(recipeLines)
      .where(
        and(
          eq(recipeLines.tenantId, tenantId),
          eq(recipeLines.ownerType, 'PRODUCT'),
          eq(recipeLines.ownerId, productId),
        ),
      );
    await tx.delete(productWaves).where(and(eq(productWaves.tenantId, tenantId), eq(productWaves.productId, productId)));
    await tx
      .delete(productDefaults)
      .where(and(eq(productDefaults.tenantId, tenantId), eq(productDefaults.productId, productId)));

    for (let index = 0; index < input.lines.length; index += 1) {
      const line = input.lines[index];
      await tx.insert(recipeLines).values({
        tenantId,
        ownerType: 'PRODUCT',
        ownerId: productId,
        componentType: line.componentType,
        ingredientId: line.componentType === 'INGREDIENT' ? line.componentId : null,
        intermediateId: line.componentType === 'INTERMEDIATE' ? line.componentId : null,
        quantity: line.quantity,
        sortOrder: index + 1,
      });
    }

    await tx
      .insert(productWaves)
      .values([...new Set(input.waveIds)].map((waveId) => ({ tenantId, productId, waveId })));

    if (input.defaults.length > 0) {
      await tx.insert(productDefaults).values(
        input.defaults.map((item) => ({
          tenantId,
          productId,
          weekday: item.weekday,
          waveId: item.waveId,
          quantity: item.quantity,
        })),
      );
    }
  }

  private async validateBook(
    tenantId: string,
    tx: Parameters<Parameters<Db['transaction']>[0]>[0],
  ): Promise<void> {
    const book = await this.recipeBook.load(tenantId, tx);
    const errors = validateRecipeBook(book);
    if (errors.length > 0) {
      throw new AppError(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Zadané údaje nejsou platné.', errors);
    }
  }

  private async buildDtos(tenantId: string, rows: ProductRow[]): Promise<ProductDto[]> {
    const lineRows = await this.db
      .select()
      .from(recipeLines)
      .where(and(eq(recipeLines.tenantId, tenantId), eq(recipeLines.ownerType, 'PRODUCT')));
    const waveRows = await this.db.select().from(productWaves).where(eq(productWaves.tenantId, tenantId));
    const defaultRows = await this.db.select().from(productDefaults).where(eq(productDefaults.tenantId, tenantId));
    const ingredientRows = await this.db.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));
    const intermediateRows = await this.db.select().from(intermediates).where(eq(intermediates.tenantId, tenantId));
    const book = await this.recipeBook.load(tenantId);
    const ingredientById = new Map(ingredientRows.map((row) => [row.id, row]));
    const intermediateById = new Map(intermediateRows.map((row) => [row.id, row]));

    return rows.map((row) => {
      const lines = lineRows
        .filter((line) => line.ownerId === row.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((line) => {
          if (line.componentType === 'INGREDIENT' && line.ingredientId) {
            const ingredient = ingredientById.get(line.ingredientId);
            return {
              componentType: 'INGREDIENT' as const,
              componentId: line.ingredientId,
              componentCode: ingredient?.code ?? '',
              componentName: ingredient?.name ?? '',
              unit: (ingredient?.unit ?? 'g') as 'g' | 'ml' | 'pcs',
              quantity: line.quantity,
            };
          }
          const intermediate = line.intermediateId ? intermediateById.get(line.intermediateId) : undefined;
          return {
            componentType: 'INTERMEDIATE' as const,
            componentId: line.intermediateId ?? '',
            componentCode: intermediate?.code ?? '',
            componentName: intermediate?.name ?? '',
            unit: 'g' as const,
            quantity: line.quantity,
          };
        });

      return {
        id: row.id,
        code: row.code,
        name: row.name,
        category: row.category as ProductDto['category'],
        description: row.description,
        weightG: row.weightG,
        priceHalers: row.priceHalers,
        vatPermille: row.vatPermille,
        bakeProgramId: row.bakeProgramId,
        piecesPerUnit: row.piecesPerUnit,
        laborSeconds: row.laborSeconds,
        prepLaborSeconds: row.prepLaborSeconds,
        prepDayBefore: row.prepDayBefore,
        isBasic: row.isBasic,
        fillUpAllowed: row.fillUpAllowed,
        onlineReservable: row.onlineReservable,
        seasonFrom: row.seasonFrom,
        seasonTo: row.seasonTo,
        sortOrder: row.sortOrder,
        isActive: row.isActive,
        lines,
        waveIds: waveRows.filter((item) => item.productId === row.id).map((item) => item.waveId),
        defaults: defaultRows
          .filter((item) => item.productId === row.id)
          .map((item) => ({ weekday: item.weekday, waveId: item.waveId, quantity: item.quantity })),
        allergens: productAllergens(book, row.id),
        materialCostHalers: roundHalfUp(materialCostHalers(book, row.id)),
      };
    });
  }

  async list(tenantId: string): Promise<ProductDto[]> {
    const rows = await this.db
      .select()
      .from(products)
      .where(eq(products.tenantId, tenantId))
      .orderBy(products.sortOrder);
    return this.buildDtos(tenantId, rows);
  }

  async detail(tenantId: string, id: string): Promise<ProductDto> {
    const row = await this.requireProduct(tenantId, id);
    const [dto] = await this.buildDtos(tenantId, [row]);
    return dto;
  }

  private rowValues(input: ProductInput) {
    return {
      code: input.code,
      name: input.name,
      category: input.category,
      description: input.description ?? '',
      weightG: input.weightG,
      priceHalers: input.priceHalers,
      vatPermille: input.vatPermille,
      bakeProgramId: input.bakeProgramId,
      piecesPerUnit: input.piecesPerUnit,
      laborSeconds: input.laborSeconds,
      prepLaborSeconds: input.prepLaborSeconds,
      prepDayBefore: input.prepDayBefore,
      isBasic: input.isBasic,
      fillUpAllowed: input.fillUpAllowed,
      onlineReservable: input.onlineReservable,
      seasonFrom: input.seasonFrom,
      seasonTo: input.seasonTo,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    };
  }

  private async writePriceHistory(
    tx: Parameters<Parameters<Db['transaction']>[0]>[0],
    tenantId: string,
    productId: string,
    today: string,
    priceHalers: number,
  ): Promise<void> {
    await tx
      .delete(productPriceHistory)
      .where(
        and(
          eq(productPriceHistory.tenantId, tenantId),
          eq(productPriceHistory.productId, productId),
          eq(productPriceHistory.validFrom, today),
        ),
      );
    await tx.insert(productPriceHistory).values({
      tenantId,
      productId,
      validFrom: today,
      priceHalers,
    });
  }

  async create(tenantId: string, input: ProductInput, today: string): Promise<ProductDto> {
    await this.assertCodeFree(tenantId, input.code);
    await this.validateReferences(tenantId, input);
    const id = randomUUID();
    try {
      await this.db.transaction(async (tx) => {
        await tx.insert(products).values({ id, tenantId, ...this.rowValues(input) });
        await this.replaceRelations(tx, tenantId, id, input);
        await this.writePriceHistory(tx, tenantId, id, today, input.priceHalers);
        await this.validateBook(tenantId, tx);
      });
    } catch (error) {
      if (pgConstraint(error) === 'products_tenant_code_uq') {
        throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
      }
      throw error;
    }
    return this.detail(tenantId, id);
  }

  async update(tenantId: string, id: string, input: ProductInput, today: string): Promise<ProductDto> {
    const existing = await this.requireProduct(tenantId, id);
    await this.assertCodeFree(tenantId, input.code, id);
    await this.validateReferences(tenantId, input);
    const priceChanged = input.priceHalers !== existing.priceHalers;
    try {
      await this.db.transaction(async (tx) => {
        await tx
          .update(products)
          .set(this.rowValues(input))
          .where(and(eq(products.tenantId, tenantId), eq(products.id, id)));
        await this.replaceRelations(tx, tenantId, id, input);
        if (priceChanged) {
          await this.writePriceHistory(tx, tenantId, id, today, input.priceHalers);
        }
        await this.validateBook(tenantId, tx);
      });
    } catch (error) {
      if (pgConstraint(error) === 'products_tenant_code_uq') {
        throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
      }
      throw error;
    }
    return this.detail(tenantId, id);
  }

  async publicList(tenantId: string): Promise<PublicProductDto[]> {
    const rows = await this.db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.isActive, true), eq(products.onlineReservable, true)))
      .orderBy(products.sortOrder);
    const book = await this.recipeBook.load(tenantId);
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      category: row.category as PublicProductDto['category'],
      description: row.description,
      weightG: row.weightG,
      priceHalers: row.priceHalers,
      allergens: productAllergens(book, row.id),
      seasonFrom: row.seasonFrom,
      seasonTo: row.seasonTo,
      prepDayBefore: row.prepDayBefore,
    }));
  }
}
