import { Inject, Injectable } from '@nestjs/common';
import type { ClosureDto, ClosureInput, ClosureLineDto } from '@bakery/contracts';
import {
  dayClosureLines,
  planItems,
  productionDays,
  products,
  reservationLines,
  reservations,
  users,
} from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { CyclesService } from './cycles.service';

@Injectable()
export class ClosuresService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly cycles: CyclesService,
  ) {}

  private async ensurePlan(tenantId: string, date: string, timezone: string): Promise<void> {
    if (date > this.clock.today(timezone)) {
      return;
    }
    await this.cycles.ensureDueCyclesClosed(tenantId);
  }

  private async plannedByProduct(db: Db | Tx, tenantId: string, date: string): Promise<Map<string, number>> {
    const rows = await db
      .select()
      .from(planItems)
      .where(and(eq(planItems.tenantId, tenantId), eq(planItems.date, date)));
    const planned = new Map<string, number>();
    for (const row of rows) {
      planned.set(row.productId, (planned.get(row.productId) ?? 0) + row.plannedQty);
    }
    return planned;
  }

  private async reservedByProduct(
    db: Db | Tx,
    tenantId: string,
    date: string,
    status: 'PICKED_UP' | 'NO_SHOW',
  ): Promise<Map<string, number>> {
    const rows = await db
      .select({
        productId: reservationLines.productId,
        quantity: reservationLines.quantity,
      })
      .from(reservationLines)
      .innerJoin(reservations, eq(reservations.id, reservationLines.reservationId))
      .where(
        and(
          eq(reservationLines.tenantId, tenantId),
          eq(reservations.date, date),
          eq(reservations.status, status),
        ),
      );
    const result = new Map<string, number>();
    for (const row of rows) {
      result.set(row.productId, (result.get(row.productId) ?? 0) + row.quantity);
    }
    return result;
  }

  async get(tenantId: string, date: string, timezone: string): Promise<ClosureDto> {
    await this.ensurePlan(tenantId, date, timezone);
    const planned = await this.plannedByProduct(this.db, tenantId, date);
    const pickedUp = await this.reservedByProduct(this.db, tenantId, date, 'PICKED_UP');
    const noShow = await this.reservedByProduct(this.db, tenantId, date, 'NO_SHOW');
    const savedRows = await this.db
      .select()
      .from(dayClosureLines)
      .where(and(eq(dayClosureLines.tenantId, tenantId), eq(dayClosureLines.date, date)));
    const saved = new Map(savedRows.map((row) => [row.productId, row]));

    const productIds = [
      ...new Set([...planned.keys(), ...saved.keys(), ...pickedUp.keys(), ...noShow.keys()]),
    ];
    const productRows = productIds.length
      ? await this.db
          .select()
          .from(products)
          .where(and(eq(products.tenantId, tenantId), inArray(products.id, productIds)))
      : [];
    const productById = new Map(productRows.map((row) => [row.id, row]));

    const lines: ClosureLineDto[] = productIds
      .map((productId) => {
        const product = productById.get(productId);
        const plannedQty = planned.get(productId) ?? 0;
        const pickedUpQty = pickedUp.get(productId) ?? 0;
        const savedLine = saved.get(productId);
        return {
          productId,
          productCode: product?.code ?? '',
          productName: product?.name ?? '',
          planned: plannedQty,
          pickedUpReserved: pickedUpQty,
          noShowReserved: noShow.get(productId) ?? 0,
          counterStock: Math.max(0, plannedQty - pickedUpQty),
          leftoverQty: savedLine?.leftoverQty ?? 0,
          soldOutMinute: savedLine?.soldOutMinute ?? null,
          sortOrder: product?.sortOrder ?? 0,
        };
      })
      .sort((a, b) => (a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.productCode.localeCompare(b.productCode)))
      .map(({ sortOrder: _sortOrder, ...line }) => line);

    const productionRows = await this.db
      .select({ day: productionDays, submittedByName: users.displayName })
      .from(productionDays)
      .leftJoin(users, eq(users.id, productionDays.closureSubmittedBy))
      .where(and(eq(productionDays.tenantId, tenantId), eq(productionDays.date, date)))
      .limit(1);
    const day = productionRows[0];

    return {
      date,
      submittedAt: day?.day.closureSubmittedAt ? day.day.closureSubmittedAt.toISOString() : null,
      submittedBy: day?.submittedByName ?? null,
      lines,
    };
  }

  async save(ctx: RequestContext, date: string, input: ClosureInput): Promise<ClosureDto> {
    const tenantId = ctx.tenant.id;
    const today = this.clock.today(ctx.settings.timezone);
    if (date > today) {
      throw AppError.ruleViolation([
        { code: 'DATE_IN_FUTURE', message: 'Uzávěrku nelze zadat dopředu.' },
      ]);
    }
    await this.ensurePlan(tenantId, date, ctx.settings.timezone);
    for (const line of input.lines) {
      if (
        line.soldOutMinute !== null &&
        (line.soldOutMinute < ctx.settings.openingMinute || line.soldOutMinute >= ctx.settings.closingMinute)
      ) {
        throw AppError.validation([
          { path: 'soldOutMinute', message: 'Čas vyprodání musí být v otevírací době.' },
        ]);
      }
    }
    if (input.lines.length > 0) {
      const productRows = await this.db
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.tenantId, tenantId),
            inArray(
              products.id,
              input.lines.map((line) => line.productId),
            ),
          ),
        );
      if (productRows.length !== new Set(input.lines.map((line) => line.productId)).size) {
        throw AppError.notFound('Výrobek');
      }
    }

    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      for (const line of input.lines) {
        await tx
          .insert(dayClosureLines)
          .values({
            tenantId,
            date,
            productId: line.productId,
            leftoverQty: line.leftoverQty,
            soldOutMinute: line.soldOutMinute,
          })
          .onConflictDoUpdate({
            target: [dayClosureLines.tenantId, dayClosureLines.date, dayClosureLines.productId],
            set: { leftoverQty: line.leftoverQty, soldOutMinute: line.soldOutMinute },
          });
      }
      await tx
        .insert(productionDays)
        .values({
          tenantId,
          date,
          walkinReleased: false,
          closureSubmittedAt: now,
          closureSubmittedBy: ctx.user?.id ?? null,
        })
        .onConflictDoUpdate({
          target: [productionDays.tenantId, productionDays.date],
          set: { closureSubmittedAt: now, closureSubmittedBy: ctx.user?.id ?? null },
        });
    });
    return this.get(tenantId, date, ctx.settings.timezone);
  }
}
