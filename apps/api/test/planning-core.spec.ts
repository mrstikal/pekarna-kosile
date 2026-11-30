import { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { orderCycles, planItems, productDefaults, products, purchaseOrders } from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { AvailabilityService } from '../src/planning/availability.service';
import { CyclesService } from '../src/planning/cycles.service';
import { DemandService } from '../src/planning/demand.service';
import { PlanContextService } from '../src/planning/plan-context.service';
import { PlanPreviewService } from '../src/planning/plan-preview.service';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('planning core', () => {
  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let planContext: PlanContextService;
  let demand: DemandService;
  let cycles: CyclesService;
  let availability: AvailabilityService;
  let preview: PlanPreviewService;

  const at0930 = new Date('2026-12-01T09:30:00+01:00');
  const at1600 = new Date('2026-12-01T16:00:00+01:00');

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    planContext = app.get(PlanContextService);
    demand = app.get(DemandService);
    cycles = app.get(CyclesService);
    availability = app.get(AvailabilityService);
    preview = app.get(PlanPreviewService);
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('forecasts the Tuesday defaults when there are no observations', async () => {
    clock.setOverride(at0930);
    const { tenantId } = await createSeededTenant(db);
    const { ctx } = await planContext.load(tenantId);
    const product = ctx.products.find((item) => item.code === 'ROHLIK');
    expect(product).toBeDefined();

    const forecast = await demand.forecast(tenantId, '2026-12-08', product!, ctx);
    const defaults = await db
      .select()
      .from(productDefaults)
      .where(
        and(
          eq(productDefaults.tenantId, tenantId),
          eq(productDefaults.productId, product!.id),
          eq(productDefaults.weekday, 2),
        ),
      );
    const byWave = new Map(defaults.map((row) => [row.waveId, row.quantity]));
    for (const waveId of product!.waveIds) {
      expect(forecast[waveId]).toBe(byWave.get(waveId) ?? 0);
    }
  });

  it('closes only past-due cycles at 09:30', async () => {
    clock.setOverride(at0930);
    const { tenantId } = await createSeededTenant(db);

    await cycles.ensureDueCyclesClosed(tenantId);

    expect(await cycles.isClosed(tenantId, '2026-12-01')).toBe(true);
    expect(await cycles.isClosed(tenantId, '2026-12-02')).toBe(false);
  });

  it('closes the next cycle at 16:00', async () => {
    clock.setOverride(at1600);
    const { tenantId } = await createSeededTenant(db);

    await cycles.ensureDueCyclesClosed(tenantId);

    expect(await cycles.isClosed(tenantId, '2026-12-01')).toBe(true);
    expect(await cycles.isClosed(tenantId, '2026-12-02')).toBe(true);
    expect(await cycles.isClosed(tenantId, '2026-12-03')).toBe(false);
  });

  it('closes a cycle with normal and prep plan items idempotently', async () => {
    clock.setOverride(at0930);
    const { tenantId } = await createSeededTenant(db);

    await cycles.closeCycle(tenantId, '2026-12-01', null);
    const cycle = await cycles.closeCycle(tenantId, '2026-12-02', null);
    const items = await db.select().from(planItems).where(eq(planItems.tenantId, tenantId));
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(['2026-12-01', '2026-12-02']).toContain(item.cycleDeliveryDate);
    }

    const productRows = await db.select().from(products).where(eq(products.tenantId, tenantId));
    const codes = new Map(productRows.map((row) => [row.id, row.code]));
    const normal = items.filter((item) => item.date === '2026-12-02');
    const prep = items.filter((item) => item.date === '2026-12-03');
    expect(normal.some((item) => codes.get(item.productId) === 'ROHLIK')).toBe(true);
    const kosileOnSecond = normal.filter((item) => codes.get(item.productId) === 'CHLEB_KOSILE');
    expect(kosileOnSecond.length).toBeGreaterThan(0);
    for (const item of kosileOnSecond) {
      expect(item.cycleDeliveryDate).toBe('2026-12-01');
    }
    const prepCodes = new Set(prep.map((item) => codes.get(item.productId)));
    expect(prepCodes.has('CHLEB_KOSILE')).toBe(true);
    expect(prepCodes.has('CROISSANT')).toBe(true);
    for (const item of prep) {
      expect(item.cycleDeliveryDate).toBe('2026-12-02');
    }

    const again = await cycles.closeCycle(tenantId, '2026-12-02', null);
    expect(again.id).toBe(cycle.id);
    const after = await db.select().from(planItems).where(eq(planItems.tenantId, tenantId));
    expect(after).toHaveLength(items.length);
    const cyclesAfter = await db.select().from(orderCycles).where(eq(orderCycles.tenantId, tenantId));
    expect(cyclesAfter).toHaveLength(2);
  });

  it('skips the purchase order proposal for a closed delivery date', async () => {
    clock.setOverride(at0930);
    const { tenantId } = await createSeededTenant(db);

    await cycles.closeCycle(tenantId, '2026-12-06', null);

    const cyclesAfter = await db
      .select()
      .from(orderCycles)
      .where(and(eq(orderCycles.tenantId, tenantId), eq(orderCycles.deliveryDate, '2026-12-06')));
    expect(cyclesAfter).toHaveLength(1);
    const orders = await db
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, '2026-12-06')));
    expect(orders).toHaveLength(0);
  });

  it('marks croissant prep as impossible on Monday while rolls stay available', async () => {
    clock.setOverride(at0930);
    const { tenantId } = await createSeededTenant(db);

    const { input, free, reasons } = await availability.compute(tenantId, '2026-12-07');
    const rohlik = input.ctx.products.find((item) => item.code === 'ROHLIK');
    const croissant = input.ctx.products.find((item) => item.code === 'CROISSANT');
    expect(rohlik).toBeDefined();
    expect(croissant).toBeDefined();

    expect(reasons[croissant!.id]).toBe('PREP_NOT_POSSIBLE');
    for (const waveId of rohlik!.waveIds) {
      expect(free[rohlik!.id][waveId]).toBeGreaterThan(0);
    }
  });

  it('computes closed-day availability from the stored plan items', async () => {
    clock.setOverride(at1600);
    const { tenantId } = await createSeededTenant(db);
    await cycles.ensureDueCyclesClosed(tenantId);

    const { input, free } = await availability.compute(tenantId, '2026-12-02');
    const rohlik = input.ctx.products.find((item) => item.code === 'ROHLIK');
    expect(rohlik).toBeDefined();

    const items = await db
      .select()
      .from(planItems)
      .where(
        and(
          eq(planItems.tenantId, tenantId),
          eq(planItems.date, '2026-12-02'),
          eq(planItems.productId, rohlik!.id),
        ),
      );
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(free[rohlik!.id][item.waveId]).toBe(Math.max(0, item.plannedQty - item.walkinQty));
    }
  });

  it('keeps a deactivated product with frozen plan items in the planning context', async () => {
    clock.setOverride(at0930);
    const { tenantId } = await createSeededTenant(db);
    await cycles.closeCycle(tenantId, '2026-12-01', null);

    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.code, 'ROHLIK')));
    const rohlik = productRows[0];
    const stored = await db
      .select()
      .from(planItems)
      .where(
        and(
          eq(planItems.tenantId, tenantId),
          eq(planItems.date, '2026-12-01'),
          eq(planItems.productId, rohlik.id),
        ),
      );
    expect(stored.length).toBeGreaterThan(0);

    await db.update(products).set({ isActive: false }).where(eq(products.id, rohlik.id));

    const { ctx, productsById } = await planContext.load(tenantId);
    expect(productsById.get(rohlik.id)?.isActive).toBe(false);
    const demandLines = (await demand.dayDemand(tenantId, '2026-12-01', ctx)).lines.filter(
      (line) => line.productId === rohlik.id,
    );
    expect(demandLines.length).toBeGreaterThan(0);
    expect(demandLines.every((line) => line.frozen)).toBe(true);

    const plan = await preview.preview(tenantId, '2026-12-01');
    const item = plan.items.find((candidate) => candidate.productId === rohlik.id);
    expect(item).toBeDefined();
    expect(item!.planned).toBeGreaterThan(0);
    const load = Object.values(plan.loadsByWave)
      .flat()
      .find((candidate) => candidate.entries.some((entry) => entry.productId === rohlik.id));
    expect(load).toBeDefined();
  });

  it('previews an open day within capacity and reports next-day prep items', async () => {
    clock.setOverride(at0930);
    const { tenantId } = await createSeededTenant(db);

    const plan = await preview.preview(tenantId, '2026-12-08');

    expect(plan.warnings.some((warning) => warning.code === 'OVER_CAPACITY')).toBe(false);
    expect(plan.ovenUsage.length).toBeGreaterThan(0);
    for (const usage of plan.ovenUsage) {
      expect(usage.usedMinutes).toBeLessThanOrEqual(usage.availableMinutes);
    }
    expect(plan.nextDayPrepItems.some((item) => item.planned > 0)).toBe(true);
  });
});
