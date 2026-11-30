import { Inject, Injectable } from '@nestjs/common';
import type {
  PricingDto,
  PricingRowDto,
  PricingSimulationDto,
  PricingSimulationInput,
  ProductDto,
} from '@bakery/contracts';
import type { CostRates, RecipeBook } from '@bakery/domain';
import {
  addDays,
  computeRates,
  marginPermille,
  materialCostHalers,
  ovenMinutesPerPiece,
  productCost,
  recommendedPrice,
  roundHalfUp,
} from '@bakery/domain';
import {
  bakePrograms,
  dayClosureLines,
  overheadEntries,
  planItems,
  productPriceHistory,
  productionDays,
  products,
  resources,
} from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, gte, inArray, lte } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { RecipeBookService } from '../catalog/recipe-book.service';
import { ProductsService } from '../catalog/products.service';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { CyclesService } from '../planning/cycles.service';

type ProductRow = typeof products.$inferSelect;

interface DataBundle {
  book: RecipeBook;
  productRows: ProductRow[];
  planItemRows: (typeof planItems.$inferSelect)[];
  overheadRows: (typeof overheadEntries.$inferSelect)[];
  programById: Map<string, typeof bakePrograms.$inferSelect>;
  resourceById: Map<string, typeof resources.$inferSelect>;
  targetMarginPermille: number;
  today: string;
  unsoldByProduct: Map<string, number>;
}

function shiftMonth(month: string, delta: number): string {
  const year = Number(month.slice(0, 4));
  const value = Number(month.slice(5, 7)) - 1 + delta;
  const nextYear = year + Math.floor(value / 12);
  const nextMonth = ((value % 12) + 12) % 12;
  return `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}`;
}

@Injectable()
export class PricingService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly recipeBook: RecipeBookService,
    private readonly cycles: CyclesService,
    private readonly productsService: ProductsService,
  ) {}

  private async loadData(tenantId: string, timezone: string): Promise<DataBundle> {
    const today = this.clock.today(timezone);
    const book = await this.recipeBook.load(tenantId);
    const productRows = await this.db.select().from(products).where(eq(products.tenantId, tenantId));
    const planItemRows = await this.db.select().from(planItems).where(eq(planItems.tenantId, tenantId));
    const overheadRows = await this.db
      .select()
      .from(overheadEntries)
      .where(eq(overheadEntries.tenantId, tenantId));
    const programRows = await this.db.select().from(bakePrograms).where(eq(bakePrograms.tenantId, tenantId));
    const resourceRows = await this.db.select().from(resources).where(eq(resources.tenantId, tenantId));

    const from = addDays(today, -28);
    const closureRows = await this.db
      .select()
      .from(productionDays)
      .where(
        and(
          eq(productionDays.tenantId, tenantId),
          gte(productionDays.date, from),
          lte(productionDays.date, today),
        ),
      );
    const closureDates = closureRows
      .filter((row) => row.closureSubmittedAt !== null)
      .map((row) => row.date);
    const unsoldByProduct = new Map<string, number>();
    if (closureDates.length > 0) {
      const leftoverRows = await this.db
        .select()
        .from(dayClosureLines)
        .where(and(eq(dayClosureLines.tenantId, tenantId), inArray(dayClosureLines.date, closureDates)));
      const plannedRows = planItemRows.filter((row) => closureDates.includes(row.date));
      const leftover = new Map<string, number>();
      for (const row of leftoverRows) {
        leftover.set(row.productId, (leftover.get(row.productId) ?? 0) + row.leftoverQty);
      }
      const planned = new Map<string, number>();
      for (const row of plannedRows) {
        planned.set(row.productId, (planned.get(row.productId) ?? 0) + row.plannedQty);
      }
      for (const [productId, plannedQty] of planned) {
        if (plannedQty > 0) {
          unsoldByProduct.set(productId, Math.min(0.5, (leftover.get(productId) ?? 0) / plannedQty));
        }
      }
    }

    return {
      book,
      productRows,
      planItemRows,
      overheadRows,
      programById: new Map(programRows.map((row) => [row.id, row])),
      resourceById: new Map(resourceRows.map((row) => [row.id, row])),
      targetMarginPermille: 200,
      today,
      unsoldByProduct,
    };
  }

  private selectRateMonth(data: DataBundle): string | null {
    const current = data.today.slice(0, 7);
    const overheads = new Set(data.overheadRows.map((row) => row.month));
    const plans = new Set(data.planItemRows.map((row) => row.date.slice(0, 7)));
    for (let offset = 1; offset <= 24; offset += 1) {
      const month = shiftMonth(current, -offset);
      if (overheads.has(month) && plans.has(month)) {
        return month;
      }
    }
    if (overheads.has(current) && plans.has(current)) {
      return current;
    }
    return null;
  }

  private ratesFor(data: DataBundle, month: string): { rates: CostRates; laborMinutes: number; ovenMinutes: number } | null {
    const items = data.planItemRows.filter((row) => row.date.startsWith(month));
    let laborMinutes = 0;
    let ovenMinutes = 0;
    for (const item of items) {
      const product = data.productRows.find((row) => row.id === item.productId);
      if (!product) {
        continue;
      }
      laborMinutes += (item.plannedQty * (product.laborSeconds + product.prepLaborSeconds)) / 60;
      const program = data.programById.get(product.bakeProgramId);
      const resource = program ? data.resourceById.get(program.resourceId) : undefined;
      if (program && resource) {
        ovenMinutes +=
          item.plannedQty *
          ovenMinutesPerPiece(program.cycleMinutes, resource.capacityUnits, product.piecesPerUnit);
      }
    }
    const entries = data.overheadRows.filter((row) => row.month === month);
    const rates = computeRates({
      entries: entries.map((row) => ({ category: row.category, amountHalers: row.amountHalers })),
      laborMinutes,
      ovenMinutes,
    });
    if (!rates) {
      return null;
    }
    return { rates, laborMinutes, ovenMinutes };
  }

  private buildRows(data: DataBundle, book: RecipeBook, rates: CostRates): PricingRowDto[] {
    const rows: PricingRowDto[] = [];
    for (const product of data.productRows) {
      if (!product.isActive) {
        continue;
      }
      const program = data.programById.get(product.bakeProgramId);
      const resource = program ? data.resourceById.get(program.resourceId) : undefined;
      const perPiece =
        program && resource
          ? ovenMinutesPerPiece(program.cycleMinutes, resource.capacityUnits, product.piecesPerUnit)
          : 0;
      const unsoldRate = data.unsoldByProduct.get(product.id) ?? 0;
      const cost = productCost({
        materialHalers: materialCostHalers(book, product.id),
        laborSecondsTotal: product.laborSeconds + product.prepLaborSeconds,
        ovenMinutesPerPiece: perPiece,
        unsoldRate,
        rates,
      });
      const margin = marginPermille(product.priceHalers, product.vatPermille, cost.total);
      rows.push({
        productId: product.id,
        code: product.code,
        name: product.name,
        priceHalers: product.priceHalers,
        vatPermille: product.vatPermille,
        materialHalers: cost.material,
        laborHalers: cost.labor,
        operationalHalers: cost.operational,
        unsoldRate,
        costHalers: roundHalfUp(cost.total),
        marginPermille: margin,
        recommendedPriceHalers: recommendedPrice(cost.total, data.targetMarginPermille, product.vatPermille),
        belowTarget: margin < data.targetMarginPermille,
      });
    }
    return rows;
  }

  async pricing(ctx: RequestContext): Promise<PricingDto> {
    const tenantId = ctx.tenant.id;
    await this.cycles.ensureDueCyclesClosed(tenantId);
    const data = await this.loadData(tenantId, ctx.settings.timezone);
    data.targetMarginPermille = ctx.settings.targetMarginPermille;
    const rateMonth = this.selectRateMonth(data);
    const ratesResult = rateMonth ? this.ratesFor(data, rateMonth) : null;
    if (!rateMonth || !ratesResult) {
      return {
        ratesAvailable: false,
        message: 'Pro výpočet sazeb chybí data o režii nebo výrobě.',
        rateMonth,
        rates: null,
        targetMarginPermille: data.targetMarginPermille,
        products: [],
      };
    }
    const rows = this.buildRows(data, data.book, ratesResult.rates);
    rows.sort((a, b) => a.marginPermille - b.marginPermille);
    return {
      ratesAvailable: true,
      rateMonth,
      rates: {
        wageRate: ratesResult.rates.wageRate,
        operationalRate: ratesResult.rates.operationalRate,
        wagePool: ratesResult.rates.wagePool,
        operationalPool: ratesResult.rates.operationalPool,
        laborMinutes: ratesResult.laborMinutes,
        ovenMinutes: ratesResult.ovenMinutes,
      },
      targetMarginPermille: data.targetMarginPermille,
      products: rows,
    };
  }

  async simulate(ctx: RequestContext, input: PricingSimulationInput): Promise<PricingSimulationDto> {
    const tenantId = ctx.tenant.id;
    await this.cycles.ensureDueCyclesClosed(tenantId);
    const data = await this.loadData(tenantId, ctx.settings.timezone);
    data.targetMarginPermille = ctx.settings.targetMarginPermille;
    const rateMonth = this.selectRateMonth(data);
    const ratesResult = rateMonth ? this.ratesFor(data, rateMonth) : null;
    if (!rateMonth || !ratesResult) {
      return { products: [] };
    }
    const simulatedBook: RecipeBook = {
      ingredients: { ...data.book.ingredients },
      intermediates: data.book.intermediates,
      products: data.book.products,
    };
    for (const override of input.ingredients) {
      const ingredient = simulatedBook.ingredients[override.ingredientId];
      if (ingredient) {
        simulatedBook.ingredients[override.ingredientId] = {
          ...ingredient,
          packPriceHalers: override.packPriceHalers,
        };
      }
    }
    const currentRows = this.buildRows(data, data.book, ratesResult.rates);
    const simulatedRows = this.buildRows(data, simulatedBook, ratesResult.rates);
    const currentById = new Map(currentRows.map((row) => [row.productId, row]));
    return {
      products: simulatedRows
        .map((simulated) => {
          const current = currentById.get(simulated.productId);
          return current
            ? {
                productId: simulated.productId,
                code: simulated.code,
                name: simulated.name,
                current,
                simulated,
              }
            : null;
        })
        .filter((row): row is NonNullable<typeof row> => row !== null),
    };
  }

  async applyPrice(ctx: RequestContext, productId: string, priceHalers: number): Promise<ProductDto> {
    if (priceHalers < 1) {
      throw AppError.validation([
        { path: 'priceHalers', message: 'Cena musí být alespoň 0,01 Kč.' },
      ]);
    }
    const tenantId = ctx.tenant.id;
    const today = this.clock.today(ctx.settings.timezone);
    await this.db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.tenantId, tenantId), eq(products.id, productId)))
        .limit(1);
      if (!rows[0]) {
        throw AppError.notFound('Výrobek');
      }
      await tx
        .update(products)
        .set({ priceHalers })
        .where(and(eq(products.tenantId, tenantId), eq(products.id, productId)));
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
    });
    return this.productsService.detail(tenantId, productId);
  }
}
