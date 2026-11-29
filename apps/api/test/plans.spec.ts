import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import {
  customers,
  ingredients,
  orderCycles,
  pickupSlots,
  planItems,
  productionDays,
  products,
  purchaseOrderLines,
  purchaseOrders,
  reservationLines,
  reservations,
  waves,
} from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { CyclesService } from '../src/planning/cycles.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('plan view and closures', () => {
  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let slug: string;
  let tenantId: string;
  let ownerCookie: string;
  let staffCookie: string;
  let bakerCookie: string;
  let rohlikId: string;
  let poledniId: string;
  let ranniOvenStart: number;

  const at0930 = new Date('2026-12-01T09:30:00+01:00');
  const password = 'Kosile2026!';

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    clock.setOverride(at0930);
    const seeded = await createSeededTenant(db);
    slug = seeded.slug;
    tenantId = seeded.tenantId;
    ownerCookie = await login(app, slug, 'majitel@kosile.example', password);
    staffCookie = await login(app, slug, 'prodavacka@kosile.example', password);
    bakerCookie = await login(app, slug, 'pekar@kosile.example', password);

    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.code, 'ROHLIK')));
    rohlikId = productRows[0].id;
    const waveRows = await db.select().from(waves).where(eq(waves.tenantId, tenantId));
    poledniId = waveRows.find((row) => row.code === 'POLEDNI')!.id;
    ranniOvenStart = waveRows.find((row) => row.code === 'RANNI')!.ovenStartMinute;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('materializes the plan before the first closure request', async () => {
    clock.setOverride(at0930);
    const fresh = await createSeededTenant(db);
    const cookie = await login(app, fresh.slug, 'majitel@kosile.example', password);
    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, fresh.tenantId), eq(products.code, 'ROHLIK')));
    const response = await request(app.getHttpServer())
      .put(`/api/t/${fresh.slug}/closures/2026-12-01`)
      .set('Cookie', cookie)
      .send({ lines: [{ productId: productRows[0].id, leftoverQty: 3, soldOutMinute: null }] })
      .expect(200);
    const line = response.body.lines.find(
      (item: { productId: string }) => item.productId === productRows[0].id,
    );
    expect(line).toBeDefined();
    expect(line.leftoverQty).toBe(3);
    expect(line.planned).toBeGreaterThan(0);
  });

  it('handles a closure before the first cycle without fabricating a plan', async () => {
    clock.setOverride(at0930);
    const fresh = await createSeededTenant(db);
    const cookie = await login(app, fresh.slug, 'majitel@kosile.example', password);
    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, fresh.tenantId), eq(products.code, 'ROHLIK')));

    const response = await request(app.getHttpServer())
      .put(`/api/t/${fresh.slug}/closures/2026-11-30`)
      .set('Cookie', cookie)
      .send({ lines: [{ productId: productRows[0].id, leftoverQty: 4, soldOutMinute: null }] })
      .expect(200);
    const line = response.body.lines.find(
      (item: { productId: string }) => item.productId === productRows[0].id,
    );
    expect(line).toBeDefined();
    expect(line.leftoverQty).toBe(4);
    expect(line.planned).toBe(0);

    const cycles = await db
      .select()
      .from(orderCycles)
      .where(and(eq(orderCycles.tenantId, fresh.tenantId), eq(orderCycles.deliveryDate, '2026-11-30')));
    expect(cycles).toHaveLength(0);
    const orders = await db
      .select()
      .from(purchaseOrders)
      .where(
        and(eq(purchaseOrders.tenantId, fresh.tenantId), eq(purchaseOrders.deliveryDate, '2026-11-30')),
      );
    expect(orders).toHaveLength(0);
  });

  it('re-attributes prep items when the next cycle was closed first', async () => {
    clock.setOverride(at0930);
    const fresh = await createSeededTenant(db);
    const owner = await login(app, fresh.slug, 'majitel@kosile.example', password);
    const cycles = app.get(CyclesService);
    await cycles.closeCycle(fresh.tenantId, '2026-12-03', null);

    const orderRows = await db
      .select()
      .from(purchaseOrders)
      .where(
        and(eq(purchaseOrders.tenantId, fresh.tenantId), eq(purchaseOrders.deliveryDate, '2026-12-03')),
      );
    const detail = await request(app.getHttpServer())
      .get(`/api/t/${fresh.slug}/purchase-orders/${orderRows[0].id}`)
      .set('Cookie', owner)
      .expect(200);
    const adjustedLine = detail.body.lines[0];
    const adjusted = await request(app.getHttpServer())
      .put(`/api/t/${fresh.slug}/purchase-orders/${orderRows[0].id}/lines`)
      .set('Cookie', owner)
      .send({ lines: [{ lineId: adjustedLine.id, packs: adjustedLine.packs + 2 }] })
      .expect(200);
    expect(adjusted.body.lines.find((line: { id: string }) => line.id === adjustedLine.id).packs).toBe(
      adjustedLine.packs + 2,
    );

    await cycles.closeCycle(fresh.tenantId, '2026-12-02', null);

    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, fresh.tenantId), eq(products.code, 'CHLEB_KOSILE')));
    const rows = await db
      .select()
      .from(planItems)
      .where(
        and(
          eq(planItems.tenantId, fresh.tenantId),
          eq(planItems.date, '2026-12-03'),
          eq(planItems.productId, productRows[0].id),
        ),
      );
    expect(rows).toHaveLength(1);
    expect(rows[0].cycleDeliveryDate).toBe('2026-12-02');
    expect(rows[0].fillupQty).toBe(0);
    expect(rows[0].plannedQty).toBe(rows[0].reservedQty + rows[0].walkinQty + rows[0].safetyQty);

    const refreshed = await request(app.getHttpServer())
      .get(`/api/t/${fresh.slug}/purchase-orders/${orderRows[0].id}`)
      .set('Cookie', owner)
      .expect(200);
    const keptLine = refreshed.body.lines.find((line: { id: string }) => line.id === adjustedLine.id);
    expect(keptLine).toBeDefined();
    expect(keptLine.packs).toBe(adjustedLine.packs + 2);
  });

  it('keeps the normative D proposal when the next-date order was already sent', async () => {
    clock.setOverride(at0930);
    const cycles = app.get(CyclesService);

    const ascending = await createSeededTenant(db);
    await cycles.closeCycle(ascending.tenantId, '2026-12-02', null);
    await cycles.closeCycle(ascending.tenantId, '2026-12-03', null);
    const ascendingOrder = await db
      .select()
      .from(purchaseOrders)
      .where(
        and(eq(purchaseOrders.tenantId, ascending.tenantId), eq(purchaseOrders.deliveryDate, '2026-12-02')),
      );
    const ascendingLines = await db
      .select()
      .from(purchaseOrderLines)
      .where(eq(purchaseOrderLines.purchaseOrderId, ascendingOrder[0].id));

    const outOfOrder = await createSeededTenant(db);
    const owner = await login(app, outOfOrder.slug, 'majitel@kosile.example', password);
    await cycles.closeCycle(outOfOrder.tenantId, '2026-12-03', null);
    const nextOrder = await db
      .select()
      .from(purchaseOrders)
      .where(
        and(eq(purchaseOrders.tenantId, outOfOrder.tenantId), eq(purchaseOrders.deliveryDate, '2026-12-03')),
      );
    await request(app.getHttpServer())
      .post(`/api/t/${outOfOrder.slug}/purchase-orders/${nextOrder[0].id}/send`)
      .set('Cookie', owner)
      .send({})
      .expect(201);
    await cycles.closeCycle(outOfOrder.tenantId, '2026-12-02', null);

    const outOfOrderRow = await db
      .select()
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.tenantId, outOfOrder.tenantId),
          eq(purchaseOrders.deliveryDate, '2026-12-02'),
        ),
      );
    const outOfOrderLines = await db
      .select()
      .from(purchaseOrderLines)
      .where(eq(purchaseOrderLines.purchaseOrderId, outOfOrderRow[0].id));

    const ascendingIngredients = await db
      .select()
      .from(ingredients)
      .where(eq(ingredients.tenantId, ascending.tenantId));
    const outOfOrderIngredients = await db
      .select()
      .from(ingredients)
      .where(eq(ingredients.tenantId, outOfOrder.tenantId));
    const ascendingCodeById = new Map(ascendingIngredients.map((row) => [row.id, row.code]));
    const outOfOrderCodeById = new Map(outOfOrderIngredients.map((row) => [row.id, row.code]));
    const orderedLines = (
      lines: { ingredientId: string; needQty: number; packs: number; quantity: number }[],
      codeById: Map<string, string>,
    ) =>
      lines
        .map((line) => ({
          code: codeById.get(line.ingredientId),
          needQty: line.needQty,
          packs: line.packs,
          quantity: line.quantity,
        }))
        .sort((a, b) => (a.code ?? '').localeCompare(b.code ?? ''));

    expect(orderedLines(outOfOrderLines, outOfOrderCodeById)).toEqual(
      orderedLines(ascendingLines, ascendingCodeById),
    );
    const sentOrder = await db
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.id, nextOrder[0].id));
    expect(sentOrder[0].status).toBe('SENT');
  });

  it('keeps a picked-up closure line visible and non-negative without a cycle', async () => {
    clock.setOverride(at0930);
    const fresh = await createSeededTenant(db);
    const owner = await login(app, fresh.slug, 'majitel@kosile.example', password);
    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, fresh.tenantId), eq(products.code, 'ROHLIK')));
    const waveRows = await db.select().from(waves).where(eq(waves.tenantId, fresh.tenantId));
    const slotRows = await db.select().from(pickupSlots).where(eq(pickupSlots.tenantId, fresh.tenantId));
    const customerRows = await db.select().from(customers).where(eq(customers.tenantId, fresh.tenantId));

    const [reservation] = await db
      .insert(reservations)
      .values({
        tenantId: fresh.tenantId,
        customerId: customerRows[0].id,
        date: '2026-11-30',
        slotId: slotRows[0].id,
        channel: 'PHONE',
        status: 'PICKED_UP',
        totalHalers: 1770,
      })
      .returning();
    await db.insert(reservationLines).values({
      tenantId: fresh.tenantId,
      reservationId: reservation.id,
      productId: productRows[0].id,
      waveId: waveRows.find((row) => row.code === 'RANNI')!.id,
      quantity: 3,
      unitPriceHalers: 590,
    });

    const response = await request(app.getHttpServer())
      .get(`/api/t/${fresh.slug}/closures/2026-11-30`)
      .set('Cookie', owner)
      .expect(200);
    const line = response.body.lines.find(
      (item: { productId: string }) => item.productId === productRows[0].id,
    );
    expect(line).toBeDefined();
    expect(line.planned).toBe(0);
    expect(line.pickedUpReserved).toBe(3);
    expect(line.counterStock).toBe(0);
  });

  it('serves the closed plan for today with items, bake tasks and oven usage', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/plans/2026-12-01`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body.normalCycle).not.toBeNull();
    expect(response.body.day.isOpen).toBe(true);
    expect(response.body.items.some((item: { planned: number }) => item.planned > 0)).toBe(true);
    const bakeTasks = response.body.tasks.filter((task: { kind: string }) => task.kind === 'BAKE');
    expect(bakeTasks.length).toBeGreaterThan(0);
    expect(bakeTasks.some((task: { startMinute: number }) => task.startMinute === ranniOvenStart)).toBe(true);
    for (const usage of response.body.ovenUsage) {
      expect(usage.usedMinutes).toBeLessThanOrEqual(usage.availableMinutes);
    }
    let withSafetyOrFillup = 0;
    for (const item of response.body.items) {
      expect(item.reserved + item.walkin + item.safety + item.fillup).toBe(item.planned);
      if (item.safety > 0 || item.fillup > 0) {
        withSafetyOrFillup += 1;
      }
    }
    expect(withSafetyOrFillup).toBeGreaterThan(0);
  });

  it('marks an open day closeable for OWNER only', async () => {
    clock.setOverride(at0930);
    const owner = await request(app.getHttpServer())
      .get(`/api/t/${slug}/plans/2026-12-03`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(owner.body.normalCycle).toBeNull();
    expect(owner.body.canClose).toBe(true);

    const staff = await request(app.getHttpServer())
      .get(`/api/t/${slug}/plans/2026-12-03`)
      .set('Cookie', staffCookie)
      .expect(200);
    expect(staff.body.canClose).toBe(false);
  });

  it('sets and clears a walk-in override', async () => {
    clock.setOverride(at0930);
    const before = await request(app.getHttpServer())
      .get(`/api/t/${slug}/plans/2026-12-03`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const findItem = (body: { items: { productId: string; waveId: string; walkin: number; hasOverride: boolean }[] }) =>
      body.items.find((item) => item.productId === rohlikId && item.waveId === poledniId)!;
    const forecast = findItem(before.body).walkin;

    const overridden = await request(app.getHttpServer())
      .put(`/api/t/${slug}/plans/2026-12-03/walkin-overrides`)
      .set('Cookie', ownerCookie)
      .send({ items: [{ productId: rohlikId, waveId: poledniId, quantity: 50 }] })
      .expect(200);
    expect(findItem(overridden.body).walkin).toBe(50);
    expect(findItem(overridden.body).hasOverride).toBe(true);

    const cleared = await request(app.getHttpServer())
      .put(`/api/t/${slug}/plans/2026-12-03/walkin-overrides`)
      .set('Cookie', ownerCookie)
      .send({ items: [{ productId: rohlikId, waveId: poledniId, quantity: null }] })
      .expect(200);
    expect(findItem(cleared.body).walkin).toBe(forecast);
    expect(findItem(cleared.body).hasOverride).toBe(false);
  });

  it('closes a cycle through the plan endpoint and rejects a second close', async () => {
    clock.setOverride(at0930);
    const closed = await request(app.getHttpServer())
      .post(`/api/t/${slug}/plans/2026-12-03/close`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(201);
    expect(closed.body.normalCycle).not.toBeNull();
    expect(closed.body.canClose).toBe(false);
    expect(closed.body.orderId).toBeTruthy();

    const again = await request(app.getHttpServer())
      .post(`/api/t/${slug}/plans/2026-12-03/close`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(422);
    expect(
      again.body.error.details.some((violation: { code: string }) => violation.code === 'PLAN_CLOSED'),
    ).toBe(true);
  });

  it('rejects an override on a closed product-day', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/plans/2026-12-01/walkin-overrides`)
      .set('Cookie', ownerCookie)
      .send({ items: [{ productId: rohlikId, waveId: poledniId, quantity: 10 }] })
      .expect(422);
    expect(
      response.body.error.details.some((violation: { code: string }) => violation.code === 'PLAN_CLOSED'),
    ).toBe(true);
  });

  it('releases walk-in protection only for today', async () => {
    clock.setOverride(at0930);
    const itemRows = await db
      .select()
      .from(planItems)
      .where(
        and(
          eq(planItems.tenantId, tenantId),
          eq(planItems.date, '2026-12-01'),
          eq(planItems.productId, rohlikId),
        ),
      );
    const waveWithWalkin = itemRows.find((row) => row.walkinQty > 0)!;
    expect(waveWithWalkin).toBeDefined();

    const totalFree = (body: { products: { productId: string; slots: { available: number }[] }[] }) => {
      const product = body.products.find((item) => item.productId === rohlikId)!;
      return product.slots.reduce((sum, slot) => sum + slot.available, 0);
    };

    const before = await request(app.getHttpServer())
      .get(`/api/t/${slug}/availability?date=2026-12-01`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const beforeFree = totalFree(before.body);

    const released = await request(app.getHttpServer())
      .post(`/api/t/${slug}/plans/2026-12-01/release-walkin`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(201);
    expect(released.body.walkinReleased).toBe(true);

    const after = await request(app.getHttpServer())
      .get(`/api/t/${slug}/availability?date=2026-12-01`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(totalFree(after.body)).toBeGreaterThan(beforeFree);

    await request(app.getHttpServer())
      .post(`/api/t/${slug}/plans/2026-12-03/release-walkin`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(422);
  });

  it('toggles a task check-off and rejects unknown keys', async () => {
    clock.setOverride(at0930);
    const plan = await request(app.getHttpServer())
      .get(`/api/t/${slug}/plans/2026-12-01`)
      .set('Cookie', bakerCookie)
      .expect(200);
    const task = plan.body.tasks.find((item: { kind: string }) => item.kind === 'BAKE');
    expect(task).toBeDefined();
    expect(task.checked).toBe(false);

    const checked = await request(app.getHttpServer())
      .post(`/api/t/${slug}/plans/2026-12-01/tasks/check`)
      .set('Cookie', bakerCookie)
      .send({ taskKey: task.key, checked: true })
      .expect(201);
    expect(checked.body).toEqual({ taskKey: task.key, checked: true });

    const afterCheck = await request(app.getHttpServer())
      .get(`/api/t/${slug}/plans/2026-12-01`)
      .set('Cookie', bakerCookie)
      .expect(200);
    const checkedTask = afterCheck.body.tasks.find((item: { key: string }) => item.key === task.key);
    expect(checkedTask.checked).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/t/${slug}/plans/2026-12-01/tasks/check`)
      .set('Cookie', bakerCookie)
      .send({ taskKey: task.key, checked: false })
      .expect(201);
    const afterUncheck = await request(app.getHttpServer())
      .get(`/api/t/${slug}/plans/2026-12-01`)
      .set('Cookie', bakerCookie)
      .expect(200);
    expect(afterUncheck.body.tasks.find((item: { key: string }) => item.key === task.key).checked).toBe(false);

    await request(app.getHttpServer())
      .post(`/api/t/${slug}/plans/2026-12-01/tasks/check`)
      .set('Cookie', bakerCookie)
      .send({ taskKey: 'UNKNOWN:KEY', checked: true })
      .expect(400);
  });

  it('saves the day closure and rejects future dates', async () => {
    clock.setOverride(at0930);
    const saved = await request(app.getHttpServer())
      .put(`/api/t/${slug}/closures/2026-12-01`)
      .set('Cookie', ownerCookie)
      .send({ lines: [{ productId: rohlikId, leftoverQty: 12, soldOutMinute: null }] })
      .expect(200);
    const line = saved.body.lines.find((item: { productId: string }) => item.productId === rohlikId);
    expect(line.leftoverQty).toBe(12);
    expect(line.planned).toBeGreaterThan(0);
    expect(line.counterStock).toBe(line.planned - line.pickedUpReserved);

    const fetched = await request(app.getHttpServer())
      .get(`/api/t/${slug}/closures/2026-12-01`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(
      fetched.body.lines.find((item: { productId: string }) => item.productId === rohlikId).leftoverQty,
    ).toBe(12);

    const production = await db
      .select()
      .from(productionDays)
      .where(and(eq(productionDays.tenantId, tenantId), eq(productionDays.date, '2026-12-01')));
    expect(production[0].closureSubmittedAt).not.toBeNull();

    const future = await request(app.getHttpServer())
      .put(`/api/t/${slug}/closures/2026-12-05`)
      .set('Cookie', ownerCookie)
      .send({ lines: [{ productId: rohlikId, leftoverQty: 1, soldOutMinute: null }] })
      .expect(422);
    expect(
      future.body.error.details.some((violation: { code: string }) => violation.code === 'DATE_IN_FUTURE'),
    ).toBe(true);
  });

  it('lets BAKER read plans and check tasks but not close the plan or read closures', async () => {
    clock.setOverride(at0930);
    await request(app.getHttpServer())
      .get(`/api/t/${slug}/plans/2026-12-02`)
      .set('Cookie', bakerCookie)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/plans/2026-12-02/close`)
      .set('Cookie', bakerCookie)
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/t/${slug}/closures/2026-12-01`)
      .set('Cookie', bakerCookie)
      .expect(403);
  });
});
