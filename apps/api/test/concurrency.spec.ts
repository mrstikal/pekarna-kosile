import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import {
  customerLinkRequests,
  customers,
  emailOutbox,
  ingredients,
  pickupSlots,
  products,
  purchaseOrders,
  reservations,
  standingOrderConflicts,
  standingOrderLines,
  standingOrders,
  stockMovements,
  users,
} from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { CyclesService } from '../src/planning/cycles.service';
import { MaterializerService } from '../src/standing-orders/materializer.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant, createSeededTenant } from './helpers/fixtures';

describe('concurrent mutations', () => {
  const db = getTestDb();
  let app: INestApplication;
  const password = 'Test1234!';

  beforeAll(async () => {
    app = await createTestApp();
    app.get(ClockService).setOverride(new Date('2026-12-01T09:30:00+01:00'));
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('sends and receives a purchase order only once under concurrent requests', async () => {
    const { tenantId, slug } = await createSeededTenant(db);
    const owner = await login(app, slug, 'majitel@kosile.example', 'Kosile2026!');
    await app.get(CyclesService).closeCycle(tenantId, '2026-12-02', null);

    const orders = await db
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, '2026-12-02')));
    const order = orders[0];
    expect(order).toBeDefined();

    const sends = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/t/${slug}/purchase-orders/${order.id}/send`)
        .set('Cookie', owner)
        .send({}),
      request(app.getHttpServer())
        .post(`/api/t/${slug}/purchase-orders/${order.id}/send`)
        .set('Cookie', owner)
        .send({}),
    ]);
    expect(sends.map((response) => response.status).sort()).toEqual([201, 409]);

    const sent = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.relatedId, order.id)));
    expect(sent).toHaveLength(1);

    const receives = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/t/${slug}/purchase-orders/${order.id}/receive`)
        .set('Cookie', owner)
        .send({}),
      request(app.getHttpServer())
        .post(`/api/t/${slug}/purchase-orders/${order.id}/receive`)
        .set('Cookie', owner)
        .send({}),
    ]);
    expect(receives.map((response) => response.status).sort()).toEqual([201, 409]);

    const receipts = await db
      .select()
      .from(stockMovements)
      .where(and(eq(stockMovements.tenantId, tenantId), eq(stockMovements.reference, `order:${order.id}`)));
    const receivedLines = receives.find((response) => response.status === 201)!.body.lines;
    expect(receipts).toHaveLength(receivedLines.filter((line: { receivedQty: number }) => line.receivedQty > 0).length);
  });

  it('keeps the ingredient price and the newest price history row in sync', async () => {
    const { tenantId, slug } = await createSeededTenant(db);
    const owner = await login(app, slug, 'majitel@kosile.example', 'Kosile2026!');
    const ingredientRows = await db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.code, 'MOUKA_T530')));
    const ingredientId = ingredientRows[0].id;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const before = await request(app.getHttpServer())
        .get(`/api/t/${slug}/ingredients/${ingredientId}`)
        .set('Cookie', owner)
        .expect(200);
      const current = before.body;
      const nextPrice = current.packPriceHalers + 100;
      const [updated, priced] = await Promise.all([
        request(app.getHttpServer())
          .put(`/api/t/${slug}/ingredients/${ingredientId}`)
          .set('Cookie', owner)
          .send({
            code: current.code,
            name: current.name,
            unit: current.unit,
            packSize: current.packSize,
            packPriceHalers: current.packPriceHalers,
            minOrderPacks: current.minOrderPacks,
            safetyStock: current.safetyStock,
            allergens: current.allergens,
            storage: current.storage,
            isPurchased: current.isPurchased,
            isActive: current.isActive,
          }),
        request(app.getHttpServer())
          .post(`/api/t/${slug}/ingredients/${ingredientId}/price`)
          .set('Cookie', owner)
          .send({ packPriceHalers: nextPrice, validFrom: '2026-12-01' }),
      ]);
      expect(updated.status).toBe(200);
      expect(priced.status).toBe(201);

      const after = await request(app.getHttpServer())
        .get(`/api/t/${slug}/ingredients/${ingredientId}`)
        .set('Cookie', owner)
        .expect(200);
      expect(after.body.packPriceHalers).toBe(after.body.history[0].packPriceHalers);
    }
  });

  it('serializes concurrent inventory counts', async () => {
    const { tenantId, slug } = await createSeededTenant(db);
    const owner = await login(app, slug, 'majitel@kosile.example', 'Kosile2026!');
    const ingredientRows = await db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.code, 'MOUKA_T530')));
    const ingredient = ingredientRows[0];

    const responses = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/t/${slug}/stock/adjustments`)
        .set('Cookie', owner)
        .send({ ingredientId: ingredient.id, countedQty: 5000, note: 'Souběžná inventura' }),
      request(app.getHttpServer())
        .post(`/api/t/${slug}/stock/adjustments`)
        .set('Cookie', owner)
        .send({ ingredientId: ingredient.id, countedQty: 5000, note: 'Souběžná inventura' }),
    ]);
    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(responses.map((response) => response.body.stock)).toEqual([5000, 5000]);

    const stock = await request(app.getHttpServer())
      .get(`/api/t/${slug}/stock`)
      .set('Cookie', owner)
      .expect(200);
    const level = stock.body.find((item: { ingredientId: string }) => item.ingredientId === ingredient.id);
    expect(level.stock).toBe(5000);
  });

  it('does not create a conflict when two standing-order runs materialize the same date', async () => {
    const { tenantId } = await createSeededTenant(db);
    const customerRows = await db
      .select()
      .from(customers)
      .where(eq(customers.tenantId, tenantId))
      .limit(1);
    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.code, 'ROHLIK')));
    const slotRows = await db.select().from(pickupSlots).where(eq(pickupSlots.tenantId, tenantId));
    const [order] = await db
      .insert(standingOrders)
      .values({
        tenantId,
        customerId: customerRows[0].id,
        slotId: slotRows[0].id,
        weekdays: [3],
        validFrom: '2026-12-02',
        validTo: '2026-12-02',
        isActive: true,
        note: '',
      })
      .returning();
    await db.insert(standingOrderLines).values({
      tenantId,
      standingOrderId: order.id,
      productId: productRows[0].id,
      quantity: 1,
    });

    const materializer = app.get(MaterializerService);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => materializer.materializeOne(tenantId, order.id)),
    );
    expect(results.reduce((sum, value) => sum + value, 0)).toBe(1);

    const created = await db
      .select()
      .from(reservations)
      .where(
        and(
          eq(reservations.tenantId, tenantId),
          eq(reservations.standingOrderId, order.id),
          eq(reservations.date, '2026-12-02'),
        ),
      );
    expect(created).toHaveLength(1);
    const conflicts = await db
      .select()
      .from(standingOrderConflicts)
      .where(
        and(
          eq(standingOrderConflicts.tenantId, tenantId),
          eq(standingOrderConflicts.standingOrderId, order.id),
        ),
      );
    expect(conflicts).toHaveLength(0);
  });

  it('links only one of two concurrently approved requests for the same customer', async () => {
    const tenant = await createBareTenant(db, {
      users: [{ email: 'owner@race.example', role: 'OWNER', displayName: 'Majitel' }],
    });
    const owner = await login(app, tenant.slug, 'owner@race.example', password);
    const customer = await request(app.getHttpServer())
      .post(`/api/t/${tenant.slug}/customers`)
      .set('Cookie', owner)
      .send({ name: 'Souběžná Zákaznice', phone: '731 555 111', kind: 'PERSON' })
      .expect(201);

    for (const name of ['První', 'Druhá']) {
      await request(app.getHttpServer())
        .post(`/api/t/${tenant.slug}/auth/register`)
        .send({
          name,
          email: `user.${randomUUID().slice(0, 8)}@race.example`,
          phone: '731 555 111',
          password,
          consent: true,
        })
        .expect(201);
    }

    const list = await request(app.getHttpServer())
      .get(`/api/t/${tenant.slug}/customer-link-requests?status=PENDING`)
      .set('Cookie', owner)
      .expect(200);
    const requests = list.body.filter(
      (item: { customer: { id: string } }) => item.customer.id === customer.body.id,
    );
    expect(requests).toHaveLength(2);

    const approvals = await Promise.all(
      requests.map((item: { id: string }) =>
        request(app.getHttpServer())
          .post(`/api/t/${tenant.slug}/customer-link-requests/${item.id}/approve`)
          .set('Cookie', owner)
          .send({}),
      ),
    );
    expect(approvals.map((response) => response.status).sort()).toEqual([201, 409]);

    const linked = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenant.tenant.id), eq(users.customerId, customer.body.id)));
    expect(linked).toHaveLength(1);
  });

  it('never leaves a rejected request linked after a racing approval', async () => {
    const tenant = await createBareTenant(db, {
      users: [{ email: 'owner@race2.example', role: 'OWNER', displayName: 'Majitel' }],
    });
    const owner = await login(app, tenant.slug, 'owner@race2.example', password);
    const customer = await request(app.getHttpServer())
      .post(`/api/t/${tenant.slug}/customers`)
      .set('Cookie', owner)
      .send({ name: 'Rychlá Zákaznice', phone: '731 555 222', kind: 'PERSON' })
      .expect(201);
    const email = `user.${randomUUID().slice(0, 8)}@race.example`;
    await request(app.getHttpServer())
      .post(`/api/t/${tenant.slug}/auth/register`)
      .send({ name: 'Rychlá', email, phone: '731 555 222', password, consent: true })
      .expect(201);

    const list = await request(app.getHttpServer())
      .get(`/api/t/${tenant.slug}/customer-link-requests?status=PENDING`)
      .set('Cookie', owner)
      .expect(200);
    const requestId = list.body.find(
      (item: { customer: { id: string } }) => item.customer.id === customer.body.id,
    ).id;

    const decisions = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/t/${tenant.slug}/customer-link-requests/${requestId}/approve`)
        .set('Cookie', owner)
        .send({}),
      request(app.getHttpServer())
        .post(`/api/t/${tenant.slug}/customer-link-requests/${requestId}/reject`)
        .set('Cookie', owner)
        .send({}),
    ]);
    expect(decisions.map((response) => response.status).sort()).toEqual([201, 409]);

    const [requestRow] = await db
      .select()
      .from(customerLinkRequests)
      .where(eq(customerLinkRequests.id, requestId));
    const [userRow] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenant.tenant.id), eq(users.email, email)));
    if (requestRow.status === 'APPROVED') {
      expect(userRow.customerId).toBe(customer.body.id);
    } else {
      expect(requestRow.status).toBe('REJECTED');
      expect(userRow.customerId).toBeNull();
    }
  });
});
