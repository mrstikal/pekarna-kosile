import { Inject, Injectable } from '@nestjs/common';
import type { DayPlan, DemandLine, PlanContext, PlanItem, ProductPlanDef } from '@bakery/domain';
import { addDays, buildDayPlan } from '@bakery/domain';
import { planItems } from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq } from 'drizzle-orm';
import { DB } from '../db/db.tokens';
import { CyclesService } from './cycles.service';
import { DemandService } from './demand.service';
import { PlanContextService } from './plan-context.service';

export interface PlanPreview extends DayPlan {
  nextDayPrepItems: PlanItem[];
}

@Injectable()
export class PlanPreviewService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly planContext: PlanContextService,
    private readonly demand: DemandService,
    private readonly cycles: CyclesService,
  ) {}

  private toPlanItem(
    ctx: PlanContext,
    productsById: Map<string, ProductPlanDef>,
    line: DemandLine,
  ): PlanItem {
    if (line.frozen) {
      return {
        productId: line.productId,
        waveId: line.waveId,
        reserved: line.reserved,
        walkin: line.walkin,
        safety: 0,
        fillup: 0,
        planned: line.frozenPlanned ?? line.reserved + line.walkin,
        frozen: true,
      };
    }
    const product = productsById.get(line.productId);
    const safety =
      product && product.isBasic
        ? Math.ceil((line.walkin * ctx.settings.walkinSafetyPermille) / 1000)
        : 0;
    return {
      productId: line.productId,
      waveId: line.waveId,
      reserved: line.reserved,
      walkin: line.walkin,
      safety,
      fillup: 0,
      planned: line.reserved + line.walkin + safety,
      frozen: false,
    };
  }

  async preview(tenantId: string, date: string, tx?: Tx): Promise<PlanPreview> {
    const db = tx ?? this.db;
    const { ctx, productsById } = await this.planContext.load(tenantId, tx);
    const normalClosed = await this.cycles.isClosed(tenantId, date, tx);

    const nextDemand = await this.demand.dayDemand(tenantId, addDays(date, 1), ctx, tx);
    const nextDayPrepItems = nextDemand.lines
      .filter((line) => productsById.get(line.productId)?.prepDayBefore)
      .map((line) => this.toPlanItem(ctx, productsById, line));
    const extraLaborMinutes = nextDayPrepItems.reduce((total, item) => {
      const product = productsById.get(item.productId);
      return total + (product ? (item.planned * product.prepLaborSeconds) / 60 : 0);
    }, 0);

    let plan: DayPlan;
    if (normalClosed) {
      const rows = await db
        .select()
        .from(planItems)
        .where(and(eq(planItems.tenantId, tenantId), eq(planItems.date, date)));
      const lines: DemandLine[] = rows.map((row) => ({
        productId: row.productId,
        waveId: row.waveId,
        reserved: row.reservedQty,
        walkin: row.walkinQty,
        frozen: true,
        frozenPlanned: row.plannedQty,
      }));
      plan = buildDayPlan(ctx, date, lines, {
        capWalkin: false,
        applyFillUp: false,
        extraLaborMinutes,
      });
    } else {
      const dayDemand = await this.demand.dayDemand(tenantId, date, ctx, tx);
      plan = buildDayPlan(ctx, date, dayDemand.lines, {
        capWalkin: true,
        applyFillUp: false,
        extraLaborMinutes,
      });
    }

    return { ...plan, nextDayPrepItems };
  }
}
