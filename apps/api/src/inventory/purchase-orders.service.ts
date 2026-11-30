import { Inject, Injectable } from '@nestjs/common';
import type {
  OrderLinesInput,
  PurchaseOrderDto,
  PurchaseOrderLineDto,
  PurchaseOrderQuery,
  PurchaseOrderSummaryDto,
  ReceiveInput,
} from '@bakery/contracts';
import type { OrderIngredient, OrderLineProposal } from '@bakery/domain';
import { addDays, explodeProduct, explainOrderLine, orderCsv, proposeOrder } from '@bakery/domain';
import {
  consumptionPostings,
  ingredients,
  planItems,
  purchaseOrderLines,
  purchaseOrders,
  stockMovements,
  tenantSettings,
} from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { RecipeBookService } from '../catalog/recipe-book.service';
import { ClockService } from '../common/clock.service';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';
import { MailService } from '../mail/mail.service';
import { orderToSupplier as orderTemplate } from '../mail/templates';
import { lockIngredients } from './stock-locks';

type OrderRow = typeof purchaseOrders.$inferSelect;

function ceilTotals(raw: Record<string, number>): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (value > 0) {
      result[id] = Math.ceil(value);
    }
  }
  return result;
}

@Injectable()
export class PurchaseOrdersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly recipeBook: RecipeBookService,
    private readonly mail: MailService,
  ) {}

  private async computeProposalLines(
    tx: Tx,
    tenantId: string,
    deliveryDate: string,
  ): Promise<{ proposal: OrderLineProposal[]; totalHalers: number }> {
    const settingsRows = await tx
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    const today = this.clock.business(settingsRows[0]?.timezone ?? 'Europe/Prague').date;
    const book = await this.recipeBook.load(tenantId, tx);
    const ingredientRows = await tx.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));

    const needItems = await tx
      .select()
      .from(planItems)
      .where(
        and(eq(planItems.tenantId, tenantId), eq(planItems.cycleDeliveryDate, deliveryDate)),
      );
    const windowItems = await tx
      .select()
      .from(planItems)
      .where(
        and(
          eq(planItems.tenantId, tenantId),
          gte(planItems.cycleDeliveryDate, today),
          lt(planItems.cycleDeliveryDate, deliveryDate),
        ),
      );
    const postingRows = await tx
      .select({ deliveryDate: consumptionPostings.cycleDeliveryDate })
      .from(consumptionPostings)
      .where(eq(consumptionPostings.tenantId, tenantId));
    const posted = new Set(postingRows.map((row) => row.deliveryDate));

    const needRaw: Record<string, number> = {};
    const pendingRaw: Record<string, number> = {};
    const explode = (items: typeof planItems.$inferSelect[], target: Record<string, number>) => {
      for (const item of items) {
        const explosion = explodeProduct(book, item.productId, item.plannedQty);
        for (const [ingredientId, quantity] of Object.entries(explosion)) {
          target[ingredientId] = (target[ingredientId] ?? 0) + quantity;
        }
      }
    };
    explode(needItems, needRaw);
    explode(
      windowItems.filter((item) => !posted.has(item.cycleDeliveryDate)),
      pendingRaw,
    );

    const incomingRaw: Record<string, number> = {};
    const sentOrders = await tx
      .select({ id: purchaseOrders.id })
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.tenantId, tenantId),
          eq(purchaseOrders.status, 'SENT'),
          gte(purchaseOrders.deliveryDate, today),
          lt(purchaseOrders.deliveryDate, deliveryDate),
        ),
      );
    if (sentOrders.length > 0) {
      const incomingLines = await tx
        .select()
        .from(purchaseOrderLines)
        .where(
          and(
            eq(purchaseOrderLines.tenantId, tenantId),
            inArray(
              purchaseOrderLines.purchaseOrderId,
              sentOrders.map((row) => row.id),
            ),
          ),
        );
      for (const line of incomingLines) {
        incomingRaw[line.ingredientId] = (incomingRaw[line.ingredientId] ?? 0) + line.quantity;
      }
    }

    const stockRows = await tx
      .select({
        ingredientId: stockMovements.ingredientId,
        total: sql<string>`coalesce(sum(${stockMovements.quantity}), 0)`,
      })
      .from(stockMovements)
      .where(eq(stockMovements.tenantId, tenantId))
      .groupBy(stockMovements.ingredientId);
    const stockNow: Record<string, number> = {};
    for (const row of stockRows) {
      stockNow[row.ingredientId] = Number(row.total);
    }

    const orderIngredients: OrderIngredient[] = ingredientRows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      unit: row.unit as 'g' | 'ml' | 'pcs',
      packSize: row.packSize,
      packPriceHalers: row.packPriceHalers,
      minOrderPacks: row.minOrderPacks,
      safetyStock: row.safetyStock,
      isPurchased: row.isPurchased,
    }));
    const proposal = proposeOrder({
      ingredients: orderIngredients,
      need: ceilTotals(needRaw),
      pending: ceilTotals(pendingRaw),
      incoming: incomingRaw,
      stockNow,
    });
    const totalHalers = proposal.reduce((total, line) => total + line.lineTotalHalers, 0);
    return { proposal, totalHalers };
  }

  async createProposal(tx: Tx, tenantId: string, deliveryDate: string): Promise<OrderRow> {
    const existing = await tx
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, deliveryDate)))
      .limit(1);
    if (existing[0]) {
      return existing[0];
    }

    const { proposal, totalHalers } = await this.computeProposalLines(tx, tenantId, deliveryDate);
    const [order] = await tx
      .insert(purchaseOrders)
      .values({
        tenantId,
        deliveryDate,
        status: 'DRAFT',
        totalHalers,
      })
      .returning();
    if (proposal.length > 0) {
      await tx.insert(purchaseOrderLines).values(
        proposal.map((line) => ({
          tenantId,
          purchaseOrderId: order.id,
          ingredientId: line.ingredientId,
          needQty: line.needQty,
          projectedStock: line.projectedStock,
          safetyStock: line.safetyStock,
          packs: line.packs,
          packSize: line.packSize,
          quantity: line.quantity,
          packPriceHalers: line.packPriceHalers,
          lineTotalHalers: line.lineTotalHalers,
        })),
      );
    }
    return order;
  }

  async refreshProposal(tx: Tx, tenantId: string, deliveryDate: string): Promise<void> {
    const existing = await tx
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, deliveryDate)))
      .limit(1);
    const order = existing[0];
    if (!order || order.status !== 'DRAFT') {
      return;
    }
    const { proposal } = await this.computeProposalLines(tx, tenantId, deliveryDate);
    const existingLines = await tx
      .select()
      .from(purchaseOrderLines)
      .where(
        and(
          eq(purchaseOrderLines.tenantId, tenantId),
          eq(purchaseOrderLines.purchaseOrderId, order.id),
        ),
      );
    const computedByIngredient = new Map(proposal.map((line) => [line.ingredientId, line]));
    for (const line of existingLines) {
      const computed = computedByIngredient.get(line.ingredientId);
      if (!computed) {
        await tx.delete(purchaseOrderLines).where(eq(purchaseOrderLines.id, line.id));
        continue;
      }
      computedByIngredient.delete(line.ingredientId);
      const quantity = line.packs * computed.packSize;
      await tx
        .update(purchaseOrderLines)
        .set({
          needQty: computed.needQty,
          projectedStock: computed.projectedStock,
          safetyStock: computed.safetyStock,
          packSize: computed.packSize,
          packPriceHalers: computed.packPriceHalers,
          quantity,
          lineTotalHalers: line.packs * computed.packPriceHalers,
        })
        .where(eq(purchaseOrderLines.id, line.id));
    }
    const toInsert = [...computedByIngredient.values()];
    if (toInsert.length > 0) {
      await tx.insert(purchaseOrderLines).values(
        toInsert.map((line) => ({
          tenantId,
          purchaseOrderId: order.id,
          ingredientId: line.ingredientId,
          needQty: line.needQty,
          projectedStock: line.projectedStock,
          safetyStock: line.safetyStock,
          packs: line.packs,
          packSize: line.packSize,
          quantity: line.quantity,
          packPriceHalers: line.packPriceHalers,
          lineTotalHalers: line.lineTotalHalers,
        })),
      );
    }
    const allLines = await tx
      .select({ lineTotalHalers: purchaseOrderLines.lineTotalHalers })
      .from(purchaseOrderLines)
      .where(
        and(
          eq(purchaseOrderLines.tenantId, tenantId),
          eq(purchaseOrderLines.purchaseOrderId, order.id),
        ),
      );
    const totalHalers = allLines.reduce((total, line) => total + line.lineTotalHalers, 0);
    await tx
      .update(purchaseOrders)
      .set({ totalHalers })
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, order.id)));
  }

  async list(tenantId: string, query: PurchaseOrderQuery, timezone: string): Promise<PurchaseOrderSummaryDto[]> {
    const today = this.clock.today(timezone);
    const from = query.from ?? addDays(today, -14);
    const to = query.to ?? addDays(today, 3);
    const rows = await this.db
      .select()
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.tenantId, tenantId),
          gte(purchaseOrders.deliveryDate, from),
          lt(purchaseOrders.deliveryDate, addDays(to, 1)),
        ),
      )
      .orderBy(asc(purchaseOrders.deliveryDate));
    const counts = await this.db
      .select({
        purchaseOrderId: purchaseOrderLines.purchaseOrderId,
        count: sql<string>`count(*)`,
      })
      .from(purchaseOrderLines)
      .where(eq(purchaseOrderLines.tenantId, tenantId))
      .groupBy(purchaseOrderLines.purchaseOrderId);
    const countByOrder = new Map(counts.map((row) => [row.purchaseOrderId, Number(row.count)]));
    return rows.map((row) => this.toSummary(row, countByOrder.get(row.id) ?? 0));
  }

  private toSummary(row: OrderRow, lineCount: number): PurchaseOrderSummaryDto {
    return {
      id: row.id,
      deliveryDate: row.deliveryDate,
      status: row.status,
      totalHalers: row.totalHalers,
      lineCount,
      sentAt: row.sentAt ? row.sentAt.toISOString() : null,
      receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
    };
  }

  async get(tenantId: string, id: string): Promise<PurchaseOrderDto> {
    return this.toDto(tenantId, id);
  }

  private async toDto(tenantId: string, id: string): Promise<PurchaseOrderDto> {
    const rows = await this.db
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, id)))
      .limit(1);
    const order = rows[0];
    if (!order) {
      throw AppError.notFound('Objednávka');
    }
    const lineRows = await this.db
      .select({ line: purchaseOrderLines, ingredient: ingredients })
      .from(purchaseOrderLines)
      .innerJoin(ingredients, eq(ingredients.id, purchaseOrderLines.ingredientId))
      .where(and(eq(purchaseOrderLines.tenantId, tenantId), eq(purchaseOrderLines.purchaseOrderId, id)))
      .orderBy(asc(ingredients.code));
    const settingsRows = await this.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    const settings = settingsRows[0];

    const lines: PurchaseOrderLineDto[] = lineRows.map(({ line, ingredient }) => ({
      id: line.id,
      ingredientId: line.ingredientId,
      code: ingredient.code,
      name: ingredient.name,
      unit: ingredient.unit as 'g' | 'ml' | 'pcs',
      needQty: line.needQty,
      projectedStock: line.projectedStock,
      safetyStock: line.safetyStock,
      packs: line.packs,
      packSize: line.packSize,
      quantity: line.quantity,
      packPriceHalers: line.packPriceHalers,
      lineTotalHalers: line.lineTotalHalers,
      receivedQty: line.receivedQty,
      explanation: explainOrderLine(
        {
          ingredientId: line.ingredientId,
          needQty: line.needQty,
          projectedStock: line.projectedStock,
          safetyStock: line.safetyStock,
          requiredQty: line.needQty + line.safetyStock - line.projectedStock,
          packs: line.packs,
          packSize: line.packSize,
          quantity: line.quantity,
          packPriceHalers: line.packPriceHalers,
          lineTotalHalers: line.lineTotalHalers,
        },
        ingredient.unit as 'g' | 'ml' | 'pcs',
      ),
    }));
    const emailText = orderTemplate({
      deliveryDate: order.deliveryDate,
      lines: lines.map((line) => ({
        name: line.name,
        packs: line.packs,
        packSize: line.packSize,
        unit: line.unit,
      })),
    }).body;
    return {
      ...this.toSummary(order, lines.length),
      lines,
      emailText,
      supplierName: settings?.supplierName ?? '',
      supplierEmail: settings?.supplierEmail ?? '',
    };
  }

  async updateLines(tenantId: string, id: string, input: OrderLinesInput): Promise<PurchaseOrderDto> {
    await this.db.transaction(async (tx) => {
      const orderRows = await tx
        .select()
        .from(purchaseOrders)
        .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, id)))
        .limit(1)
        .for('update');
      const order = orderRows[0];
      if (!order) {
        throw AppError.notFound('Objednávka');
      }
      if (order.status !== 'DRAFT') {
        throw AppError.conflict('INVALID_TRANSITION', 'Tuto změnu stavu nelze provést.');
      }
      for (const entry of input.lines) {
        const lineRows = await tx
          .select()
          .from(purchaseOrderLines)
          .where(
            and(
              eq(purchaseOrderLines.tenantId, tenantId),
              eq(purchaseOrderLines.purchaseOrderId, id),
              eq(purchaseOrderLines.id, entry.lineId),
            ),
          )
          .limit(1);
        const line = lineRows[0];
        if (!line) {
          throw AppError.notFound('Položka objednávky');
        }
        await tx
          .update(purchaseOrderLines)
          .set({
            packs: entry.packs,
            quantity: entry.packs * line.packSize,
            lineTotalHalers: entry.packs * line.packPriceHalers,
          })
          .where(eq(purchaseOrderLines.id, line.id));
      }
      const allLines = await tx
        .select({ lineTotalHalers: purchaseOrderLines.lineTotalHalers })
        .from(purchaseOrderLines)
        .where(and(eq(purchaseOrderLines.tenantId, tenantId), eq(purchaseOrderLines.purchaseOrderId, id)));
      const totalHalers = allLines.reduce((total, line) => total + line.lineTotalHalers, 0);
      await tx
        .update(purchaseOrders)
        .set({ totalHalers })
        .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, id)));
    });
    return this.toDto(tenantId, id);
  }

  async send(tenantId: string, id: string, userId: string | null): Promise<PurchaseOrderDto> {
    await this.db.transaction(async (tx) => {
      const orderRows = await tx
        .select()
        .from(purchaseOrders)
        .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, id)))
        .limit(1)
        .for('update');
      const order = orderRows[0];
      if (!order) {
        throw AppError.notFound('Objednávka');
      }
      if (order.status !== 'DRAFT') {
        throw AppError.conflict('INVALID_TRANSITION', 'Tuto změnu stavu nelze provést.');
      }
      const settingsRows = await tx
        .select()
        .from(tenantSettings)
        .where(eq(tenantSettings.tenantId, tenantId))
        .limit(1);
      const settings = settingsRows[0];
      if (!settings?.supplierEmail) {
        throw AppError.ruleViolation([
          {
            code: 'SUPPLIER_EMAIL_MISSING',
            message: 'Doplňte e-mail dodavatele v Provozu. Objednávku bez něj nelze odeslat.',
          },
        ]);
      }
      const lines = await tx
        .select({ line: purchaseOrderLines, ingredient: ingredients })
        .from(purchaseOrderLines)
        .innerJoin(ingredients, eq(ingredients.id, purchaseOrderLines.ingredientId))
        .where(and(eq(purchaseOrderLines.tenantId, tenantId), eq(purchaseOrderLines.purchaseOrderId, id)))
        .orderBy(asc(ingredients.code));
      const now = this.clock.now();
      await tx
        .update(purchaseOrders)
        .set({ status: 'SENT', sentAt: now, sentBy: userId })
        .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, id)));
      if (settings?.supplierEmail) {
        const template = orderTemplate({
          deliveryDate: order.deliveryDate,
          lines: lines.map(({ line, ingredient }) => ({
            name: ingredient.name,
            packs: line.packs,
            packSize: line.packSize,
            unit: ingredient.unit as 'g' | 'ml' | 'pcs',
          })),
        });
        await this.mail.send(
          {
            tenantId,
            to: settings.supplierEmail,
            subject: template.subject,
            body: template.body,
            kind: 'orderToSupplier',
            relatedId: id,
          },
          tx,
        );
      }
    });
    return this.toDto(tenantId, id);
  }

  async receive(
    tenantId: string,
    id: string,
    input: ReceiveInput,
    userId: string | null,
  ): Promise<PurchaseOrderDto> {
    await this.db.transaction(async (tx) => {
      const orderRows = await tx
        .select()
        .from(purchaseOrders)
        .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, id)))
        .limit(1)
        .for('update');
      const order = orderRows[0];
      if (!order) {
        throw AppError.notFound('Objednávka');
      }
      if (order.status !== 'SENT') {
        throw AppError.conflict('INVALID_TRANSITION', 'Tuto změnu stavu nelze provést.');
      }
      const lineRows = await tx
        .select()
        .from(purchaseOrderLines)
        .where(and(eq(purchaseOrderLines.tenantId, tenantId), eq(purchaseOrderLines.purchaseOrderId, id)));
      await lockIngredients(
        tx,
        tenantId,
        lineRows.map((line) => line.ingredientId),
      );
      const provided = new Map((input.lines ?? []).map((line) => [line.lineId, line.receivedQty]));
      const now = this.clock.now();
      for (const line of lineRows) {
        const receivedQty = provided.get(line.id) ?? line.quantity;
        await tx
          .update(purchaseOrderLines)
          .set({ receivedQty })
          .where(eq(purchaseOrderLines.id, line.id));
        if (receivedQty > 0) {
          await tx.insert(stockMovements).values({
            tenantId,
            ingredientId: line.ingredientId,
            at: now,
            type: 'RECEIPT',
            quantity: receivedQty,
            reference: `order:${id}`,
            note: '',
            userId,
          });
        }
      }
      await tx
        .update(purchaseOrders)
        .set({ status: 'RECEIVED', receivedAt: now, receivedBy: userId })
        .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, id)));
    });
    return this.toDto(tenantId, id);
  }

  async csv(tenantId: string, id: string): Promise<{ filename: string; content: string }> {
    const dto = await this.toDto(tenantId, id);
    const rows = dto.lines.map((line) => ({
      ingredientId: line.ingredientId,
      needQty: line.needQty,
      projectedStock: line.projectedStock,
      safetyStock: line.safetyStock,
      requiredQty: line.quantity,
      packs: line.packs,
      packSize: line.packSize,
      quantity: line.quantity,
      packPriceHalers: line.packPriceHalers,
      lineTotalHalers: line.lineTotalHalers,
      code: line.code,
      name: line.name,
      unit: line.unit,
    }));
    return { filename: `objednavka-${dto.deliveryDate}.csv`, content: orderCsv(rows) };
  }
}
