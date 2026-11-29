import { Inject, Injectable } from '@nestjs/common';
import type {
  ConflictDto,
  ConflictQuery,
  StandingOrderDto,
  StandingOrderInput,
} from '@bakery/contracts';
import { customers, pickupSlots, products, standingOrderConflicts, standingOrderLines, standingOrders } from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';
import { MaterializerService } from './materializer.service';

type StandingOrderRow = typeof standingOrders.$inferSelect;

@Injectable()
export class StandingOrdersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly materializer: MaterializerService,
  ) {}

  private async validate(
    db: Db | Tx,
    tenantId: string,
    input: StandingOrderInput,
  ): Promise<void> {
    const customerRows = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.id, input.customerId)))
      .limit(1);
    if (!customerRows[0]) {
      throw AppError.notFound('Zákazník');
    }
    const slotRows = await db
      .select({ id: pickupSlots.id })
      .from(pickupSlots)
      .where(and(eq(pickupSlots.tenantId, tenantId), eq(pickupSlots.id, input.slotId)))
      .limit(1);
    if (!slotRows[0]) {
      throw AppError.notFound('Výdejní okno');
    }
    const productIds = input.lines.map((line) => line.productId);
    const productRows = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.tenantId, tenantId), inArray(products.id, productIds)));
    if (productRows.length !== new Set(productIds).size) {
      throw AppError.notFound('Výrobek');
    }
  }

  private async loadDtos(tenantId: string, ids: string[]): Promise<StandingOrderDto[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.db
      .select({ order: standingOrders, customer: customers, slot: pickupSlots })
      .from(standingOrders)
      .innerJoin(customers, eq(customers.id, standingOrders.customerId))
      .innerJoin(pickupSlots, eq(pickupSlots.id, standingOrders.slotId))
      .where(and(eq(standingOrders.tenantId, tenantId), inArray(standingOrders.id, ids)))
      .orderBy(asc(standingOrders.createdAt));
    const lineRows = await this.db
      .select({
        standingOrderId: standingOrderLines.standingOrderId,
        productId: standingOrderLines.productId,
        productName: products.name,
        quantity: standingOrderLines.quantity,
      })
      .from(standingOrderLines)
      .innerJoin(products, eq(products.id, standingOrderLines.productId))
      .where(
        and(eq(standingOrderLines.tenantId, tenantId), inArray(standingOrderLines.standingOrderId, ids)),
      )
      .orderBy(asc(standingOrderLines.productId));
    const linesByOrder = new Map<string, { productId: string; productName: string; quantity: number }[]>();
    for (const line of lineRows) {
      const list = linesByOrder.get(line.standingOrderId) ?? [];
      list.push({ productId: line.productId, productName: line.productName, quantity: line.quantity });
      linesByOrder.set(line.standingOrderId, list);
    }
    return rows.map((row) => this.toDto(row.order, row.customer, row.slot, linesByOrder.get(row.order.id) ?? []));
  }

  private toDto(
    order: StandingOrderRow,
    customer: { id: string; name: string; phone: string },
    slot: { id: string; startMinute: number; endMinute: number },
    lines: { productId: string; productName: string; quantity: number }[],
  ): StandingOrderDto {
    return {
      id: order.id,
      customer: { id: customer.id, name: customer.name, phone: customer.phone },
      slot: { id: slot.id, startMinute: slot.startMinute, endMinute: slot.endMinute },
      weekdays: order.weekdays,
      validFrom: order.validFrom,
      validTo: order.validTo,
      note: order.note,
      isActive: order.isActive,
      lines,
      createdAt: order.createdAt.toISOString(),
    };
  }

  async list(tenantId: string): Promise<StandingOrderDto[]> {
    const rows = await this.db
      .select({ id: standingOrders.id })
      .from(standingOrders)
      .where(eq(standingOrders.tenantId, tenantId))
      .orderBy(asc(standingOrders.createdAt));
    return this.loadDtos(
      tenantId,
      rows.map((row) => row.id),
    );
  }

  async create(tenantId: string, input: StandingOrderInput): Promise<StandingOrderDto> {
    const id = await this.db.transaction(async (tx) => {
      await this.validate(tx, tenantId, input);
      const [order] = await tx
        .insert(standingOrders)
        .values({
          tenantId,
          customerId: input.customerId,
          slotId: input.slotId,
          weekdays: sortedWeekdays(input.weekdays),
          validFrom: input.validFrom,
          validTo: input.validTo,
          note: input.note ?? '',
          isActive: input.isActive ?? true,
        })
        .returning();
      await tx.insert(standingOrderLines).values(
        input.lines.map((line) => ({
          tenantId,
          standingOrderId: order.id,
          productId: line.productId,
          quantity: line.quantity,
        })),
      );
      return order.id;
    });
    await this.materializer.materializeOne(tenantId, id);
    const dtos = await this.loadDtos(tenantId, [id]);
    return dtos[0];
  }

  async update(tenantId: string, id: string, input: StandingOrderInput): Promise<StandingOrderDto> {
    await this.db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: standingOrders.id, isActive: standingOrders.isActive })
        .from(standingOrders)
        .where(and(eq(standingOrders.tenantId, tenantId), eq(standingOrders.id, id)))
        .limit(1);
      if (!rows[0]) {
        throw AppError.notFound('Stálá objednávka');
      }
      await this.validate(tx, tenantId, input);
      await tx
        .update(standingOrders)
        .set({
          customerId: input.customerId,
          slotId: input.slotId,
          weekdays: sortedWeekdays(input.weekdays),
          validFrom: input.validFrom,
          validTo: input.validTo,
          note: input.note ?? '',
          isActive: input.isActive ?? rows[0].isActive,
        })
        .where(and(eq(standingOrders.tenantId, tenantId), eq(standingOrders.id, id)));
      await tx
        .delete(standingOrderLines)
        .where(and(eq(standingOrderLines.tenantId, tenantId), eq(standingOrderLines.standingOrderId, id)));
      await tx.insert(standingOrderLines).values(
        input.lines.map((line) => ({
          tenantId,
          standingOrderId: id,
          productId: line.productId,
          quantity: line.quantity,
        })),
      );
    });
    await this.materializer.materializeOne(tenantId, id);
    const dtos = await this.loadDtos(tenantId, [id]);
    return dtos[0];
  }

  async listConflicts(tenantId: string, query: ConflictQuery): Promise<ConflictDto[]> {
    const conditions = [eq(standingOrderConflicts.tenantId, tenantId)];
    if (query.resolved !== undefined) {
      conditions.push(eq(standingOrderConflicts.resolved, query.resolved === 'true'));
    }
    const rows = await this.db
      .select({ conflict: standingOrderConflicts, customerName: customers.name })
      .from(standingOrderConflicts)
      .innerJoin(standingOrders, eq(standingOrders.id, standingOrderConflicts.standingOrderId))
      .innerJoin(customers, eq(customers.id, standingOrders.customerId))
      .where(and(...conditions))
      .orderBy(asc(standingOrderConflicts.date), asc(standingOrderConflicts.createdAt));
    return rows.map((row) => this.conflictDto(row.conflict, row.customerName));
  }

  async resolveConflict(tenantId: string, id: string): Promise<ConflictDto> {
    const rows = await this.db
      .select({ conflict: standingOrderConflicts, customerName: customers.name })
      .from(standingOrderConflicts)
      .innerJoin(standingOrders, eq(standingOrders.id, standingOrderConflicts.standingOrderId))
      .innerJoin(customers, eq(customers.id, standingOrders.customerId))
      .where(and(eq(standingOrderConflicts.tenantId, tenantId), eq(standingOrderConflicts.id, id)))
      .limit(1);
    const row = rows[0];
    if (!row) {
      throw AppError.notFound('Konflikt');
    }
    const [updated] = await this.db
      .update(standingOrderConflicts)
      .set({ resolved: true })
      .where(and(eq(standingOrderConflicts.tenantId, tenantId), eq(standingOrderConflicts.id, id)))
      .returning();
    return this.conflictDto(updated, row.customerName);
  }

  private conflictDto(
    conflict: typeof standingOrderConflicts.$inferSelect,
    customerName: string,
  ): ConflictDto {
    return {
      id: conflict.id,
      standingOrderId: conflict.standingOrderId,
      customerName,
      date: conflict.date,
      reason: conflict.reason as 'PARTIAL' | 'FAILED',
      message: conflict.message,
      resolved: conflict.resolved,
      createdAt: conflict.createdAt.toISOString(),
    };
  }
}

function sortedWeekdays(weekdays: number[]): number[] {
  return [...new Set(weekdays)].sort((a, b) => a - b);
}
