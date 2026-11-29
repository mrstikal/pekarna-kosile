import { Inject, Injectable } from '@nestjs/common';
import type {
  CycleInfoDto,
  PlanItemViewDto,
  PlanTaskDto,
  PlanViewDto,
  TaskCheckInput,
  WalkinOverridesInput,
} from '@bakery/contracts';
import { addDays, buildTimeline, cycleDeliveryDateFor, dayInfo } from '@bakery/domain';
import {
  orderCycles,
  planItems,
  planTaskChecks,
  productionDays,
  purchaseOrders,
  walkinOverrides,
} from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import type { RequestContext } from '../auth/request-context';
import { AppError } from '../common/errors';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { lockDays } from '../db/locks';
import { CyclesService } from './cycles.service';
import { PlanContextService } from './plan-context.service';
import { PlanPreviewService } from './plan-preview.service';

function cycleInfo(row: typeof orderCycles.$inferSelect | undefined): CycleInfoDto | null {
  if (!row) {
    return null;
  }
  return { deliveryDate: row.deliveryDate, closedAt: row.closedAt.toISOString() };
}

@Injectable()
export class PlanViewService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly planContext: PlanContextService,
    private readonly planPreview: PlanPreviewService,
    private readonly cycles: CyclesService,
  ) {}

  async get(ctx: RequestContext, date: string): Promise<PlanViewDto> {
    const tenantId = ctx.tenant.id;
    await this.cycles.ensureDueCyclesClosed(tenantId);
    const bundle = await this.planContext.load(tenantId);
    const preview = await this.planPreview.preview(tenantId, date);
    const today = this.clock.today(ctx.settings.timezone);
    const day = dayInfo(date, bundle.ctx.calendar);
    const prepDate = addDays(date, -1);

    const cycleRows = await this.db
      .select()
      .from(orderCycles)
      .where(and(eq(orderCycles.tenantId, tenantId), inArray(orderCycles.deliveryDate, [date, prepDate])));
    const normalRow = cycleRows.find((row) => row.deliveryDate === date);
    const prepRow = cycleRows.find((row) => row.deliveryDate === prepDate);
    const closedCycles = new Set(cycleRows.map((row) => row.deliveryDate));

    const checkRows = await this.db
      .select({ taskKey: planTaskChecks.taskKey })
      .from(planTaskChecks)
      .where(and(eq(planTaskChecks.tenantId, tenantId), eq(planTaskChecks.date, date)));
    const checkedKeys = new Set(checkRows.map((row) => row.taskKey));

    const overrideRows = await this.db
      .select()
      .from(walkinOverrides)
      .where(and(eq(walkinOverrides.tenantId, tenantId), eq(walkinOverrides.date, date)));
    const overrideKeys = new Set(overrideRows.map((row) => `${row.productId}|${row.waveId}`));

    const releaseRows = await this.db
      .select()
      .from(productionDays)
      .where(and(eq(productionDays.tenantId, tenantId), eq(productionDays.date, date)))
      .limit(1);
    const orderRows = await this.db
      .select({ id: purchaseOrders.id })
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, date)))
      .limit(1);

    const timeline = buildTimeline(
      bundle.ctx,
      bundle.book,
      Object.fromEntries(
        Object.entries(bundle.book.intermediates).map(([id, intermediate]) => [id, intermediate.name]),
      ),
      preview,
      preview.nextDayPrepItems,
    );

    const planItemRows = await this.db
      .select()
      .from(planItems)
      .where(and(eq(planItems.tenantId, tenantId), eq(planItems.date, date)));
    const planItemMap = new Map(planItemRows.map((row) => [`${row.productId}|${row.waveId}`, row]));

    const items: PlanItemViewDto[] = preview.items.map((item) => {
      const product = bundle.productsById.get(item.productId);
      const wave = bundle.ctx.waves.find((candidate) => candidate.id === item.waveId);
      const closed =
        product !== undefined && closedCycles.has(cycleDeliveryDateFor(date, product.prepDayBefore));
      const stored = closed ? planItemMap.get(`${item.productId}|${item.waveId}`) : undefined;
      return {
        productId: item.productId,
        productCode: product?.code ?? '',
        productName: product?.name ?? '',
        waveId: item.waveId,
        waveName: wave?.name ?? '',
        state: closed ? 'CLOSED' : 'OPEN',
        reserved: stored?.reservedQty ?? item.reserved,
        walkin: stored?.walkinQty ?? item.walkin,
        safety: stored?.safetyQty ?? item.safety,
        fillup: stored?.fillupQty ?? item.fillup,
        planned: stored?.plannedQty ?? item.planned,
        hasOverride: overrideKeys.has(`${item.productId}|${item.waveId}`),
      };
    });

    const tasks: PlanTaskDto[] = timeline.tasks.map((task) => ({
      ...task,
      checked: checkedKeys.has(task.key),
    }));
    const warnings = [...preview.warnings, ...timeline.warnings].map((warning) => ({
      code: warning.code,
      message: warning.message,
    }));

    return {
      date,
      day,
      normalCycle: cycleInfo(normalRow),
      prepCycle: cycleInfo(prepRow),
      walkinReleased: releaseRows[0]?.walkinReleased ?? false,
      items,
      ovenUsage: preview.ovenUsage.map((usage) => ({
        waveId: usage.waveId,
        resourceId: usage.resourceId,
        resourceName: bundle.ctx.resources.find((resource) => resource.id === usage.resourceId)?.name ?? '',
        usedMinutes: usage.usedMinutes,
        availableMinutes: usage.availableMinutes,
      })),
      labor: preview.labor,
      tasks,
      warnings,
      canClose:
        ctx.user?.role === 'OWNER' && day.isOpen && date >= today && normalRow === undefined,
      orderId: orderRows[0]?.id ?? null,
    };
  }

  async closePlan(ctx: RequestContext, date: string): Promise<PlanViewDto> {
    const tenantId = ctx.tenant.id;
    await this.cycles.ensureDueCyclesClosed(tenantId);
    const today = this.clock.today(ctx.settings.timezone);
    if (date < today) {
      throw AppError.ruleViolation([
        { code: 'DATE_IN_PAST', message: 'Pro tento den už plán uzavřít nelze.' },
      ]);
    }
    if (await this.cycles.isClosed(tenantId, date)) {
      throw AppError.ruleViolation([
        { code: 'PLAN_CLOSED', message: 'Plán pro tento den je už uzavřený.' },
      ]);
    }
    await this.cycles.closeCycle(tenantId, date, ctx.user?.id ?? null);
    return this.get(ctx, date);
  }

  async releaseWalkin(ctx: RequestContext, date: string): Promise<PlanViewDto> {
    const tenantId = ctx.tenant.id;
    await this.cycles.ensureDueCyclesClosed(tenantId);
    const today = this.clock.today(ctx.settings.timezone);
    if (date !== today || !(await this.cycles.isClosed(tenantId, date))) {
      throw AppError.ruleViolation([
        {
          code: 'WALKIN_RELEASE_NOT_ALLOWED',
          message: 'Ochranu pultu lze uvolnit jen pro dnešní uzavřený plán.',
        },
      ]);
    }
    await this.db
      .insert(productionDays)
      .values({ tenantId, date, walkinReleased: true })
      .onConflictDoUpdate({
        target: [productionDays.tenantId, productionDays.date],
        set: { walkinReleased: true },
      });
    return this.get(ctx, date);
  }

  async setOverrides(ctx: RequestContext, date: string, input: WalkinOverridesInput): Promise<PlanViewDto> {
    const tenantId = ctx.tenant.id;
    await this.cycles.ensureDueCyclesClosed(tenantId);
    const today = this.clock.today(ctx.settings.timezone);
    if (date < today) {
      throw AppError.ruleViolation([
        { code: 'DATE_IN_PAST', message: 'Na tento den už plán měnit nelze.' },
      ]);
    }
    await this.db.transaction(async (tx) => {
      await lockDays(tx, tenantId, [date]);
      const bundle = await this.planContext.load(tenantId, tx);
      for (const item of input.items) {
        const product = bundle.productsById.get(item.productId);
        if (!product) {
          throw AppError.notFound('Výrobek');
        }
        if (!product.waveIds.includes(item.waveId)) {
          throw AppError.validation([
            { path: 'items', message: 'Vybraná vlna pro výrobek neexistuje.' },
          ]);
        }
        if (await this.cycles.productDayClosed(tenantId, product, date, tx)) {
          throw AppError.ruleViolation([
            { code: 'PLAN_CLOSED', message: 'Plán pro tento den je už uzavřený.' },
          ]);
        }
      }
      for (const item of input.items) {
        if (item.quantity === null) {
          await tx
            .delete(walkinOverrides)
            .where(
              and(
                eq(walkinOverrides.tenantId, tenantId),
                eq(walkinOverrides.date, date),
                eq(walkinOverrides.productId, item.productId),
                eq(walkinOverrides.waveId, item.waveId),
              ),
            );
          continue;
        }
        await tx
          .insert(walkinOverrides)
          .values({
            tenantId,
            date,
            productId: item.productId,
            waveId: item.waveId,
            quantity: item.quantity,
          })
          .onConflictDoUpdate({
            target: [
              walkinOverrides.tenantId,
              walkinOverrides.date,
              walkinOverrides.productId,
              walkinOverrides.waveId,
            ],
            set: { quantity: item.quantity },
          });
      }
    });
    return this.get(ctx, date);
  }

  async checkTask(
    ctx: RequestContext,
    date: string,
    input: TaskCheckInput,
  ): Promise<{ taskKey: string; checked: boolean }> {
    const tenantId = ctx.tenant.id;
    const view = await this.get(ctx, date);
    const known = new Set(view.tasks.map((task) => task.key));
    if (!known.has(input.taskKey)) {
      throw AppError.validation([{ path: 'taskKey', message: 'Úkol nebyl nalezen.' }]);
    }
    if (input.checked) {
      await this.db
        .insert(planTaskChecks)
        .values({
          tenantId,
          date,
          taskKey: input.taskKey,
          checkedAt: this.clock.now(),
          userId: ctx.user?.id ?? null,
        })
        .onConflictDoUpdate({
          target: [planTaskChecks.tenantId, planTaskChecks.date, planTaskChecks.taskKey],
          set: { checkedAt: this.clock.now(), userId: ctx.user?.id ?? null },
        });
    } else {
      await this.db
        .delete(planTaskChecks)
        .where(
          and(
            eq(planTaskChecks.tenantId, tenantId),
            eq(planTaskChecks.date, date),
            eq(planTaskChecks.taskKey, input.taskKey),
          ),
        );
    }
    return { taskKey: input.taskKey, checked: input.checked };
  }
}

