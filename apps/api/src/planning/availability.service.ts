import { Inject, Injectable } from '@nestjs/common';
import type { AvailabilityInput } from '@bakery/domain';
import { addDays, availabilityForDay } from '@bakery/domain';
import { orderCycles, planItems, productionDays } from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import { DB } from '../db/db.tokens';
import { CyclesService } from './cycles.service';
import { DemandService } from './demand.service';
import { PlanContextService } from './plan-context.service';

export interface AvailabilityComputation {
  input: AvailabilityInput;
  free: Record<string, Record<string, number>>;
  reasons: Record<string, string | null>;
}

@Injectable()
export class AvailabilityService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly planContext: PlanContextService,
    private readonly demand: DemandService,
    private readonly cycles: CyclesService,
  ) {}

  async input(tenantId: string, date: string, tx?: Tx): Promise<AvailabilityInput> {
    if (!tx) {
      await this.cycles.ensureDueCyclesClosed(tenantId);
    }
    const db = tx ?? this.db;
    const { ctx } = await this.planContext.load(tenantId, tx);
    const prev = await this.demand.dayDemand(tenantId, addDays(date, -1), ctx, tx);
    const day = await this.demand.dayDemand(tenantId, date, ctx, tx);
    const next = await this.demand.dayDemand(tenantId, addDays(date, 1), ctx, tx);
    const itemRows = await db
      .select()
      .from(planItems)
      .where(and(eq(planItems.tenantId, tenantId), eq(planItems.date, date)));
    const releaseRows = await db
      .select()
      .from(productionDays)
      .where(and(eq(productionDays.tenantId, tenantId), eq(productionDays.date, date)))
      .limit(1);
    const cycleRows = await db
      .select({ deliveryDate: orderCycles.deliveryDate })
      .from(orderCycles)
      .where(
        and(
          eq(orderCycles.tenantId, tenantId),
          inArray(orderCycles.deliveryDate, [date, addDays(date, -1)]),
        ),
      );
    const currentReserved = await this.demand.currentReserved(tenantId, date, tx);

    const closedItems: Record<string, Record<string, { planned: number; walkin: number }>> = {};
    for (const row of itemRows) {
      closedItems[row.productId] ??= {};
      closedItems[row.productId][row.waveId] = { planned: row.plannedQty, walkin: row.walkinQty };
    }

    return {
      ctx,
      date,
      prev,
      day,
      next,
      closedItems,
      closedCycles: new Set(cycleRows.map((row) => row.deliveryDate)),
      currentReserved,
      walkinReleased: releaseRows[0]?.walkinReleased ?? false,
    };
  }

  async compute(tenantId: string, date: string, tx?: Tx): Promise<AvailabilityComputation> {
    const input = await this.input(tenantId, date, tx);
    const { free, reasons } = availabilityForDay(input);
    return { input, free, reasons };
  }
}
