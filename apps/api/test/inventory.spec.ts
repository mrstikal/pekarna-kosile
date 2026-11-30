import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import {
  consumptionPostings,
  emailOutbox,
  ingredients,
  purchaseOrders,
  stockMovements,
  tenantSettings,
} from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { ConsumptionService } from '../src/inventory/consumption.service';
import { RemindersService } from '../src/inventory/reminders.service';
import { CyclesService } from '../src/planning/cycles.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('inventory and purchasing', () => {
  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let slug: string;
  let tenantId: string;
  let ownerCookie: string;
  let bakerCookie: string;
  let moukaId: string;
  let orderId: string;

  const password = 'Kosile2026!';

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    clock.setOverride(new Date('2026-12-01T16:00:00+01:00'));
    const seeded = await createSeededTenant(db);
    slug = seeded.slug;
    tenantId = seeded.tenantId;
    ownerCookie = await login(app, slug, 'majitel@kosile.example', password);
    bakerCookie = await login(app, slug, 'pekar@kosile.example', password);

    const rows = await db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.code, 'MOUKA_T530')));
    moukaId = rows[0].id;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('reports stock as three times the safety stock for purchased ingredients', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/stock`)
      .set('Cookie', bakerCookie)
      .expect(200);
    const byCode = new Map(
      response.body.map((item: { code: string; stock: number; safetyStock: number; isPurchased: boolean }) => [
        item.code,
        item,
      ]),
    );
    const rows = await db.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));
    for (const row of rows) {
      const item = byCode.get(row.code) as {
        stock: number;
        safetyStock: number;
        isPurchased: boolean;
        belowSafety: boolean;
      };
      if (row.isPurchased) {
        expect(item.stock).toBe(3 * row.safetyStock);
        expect(item.belowSafety).toBe(false);
      } else {
        expect(item.stock).toBe(0);
      }
    }
  });

  it('posts an inventory count as an adjustment', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/stock/adjustments`)
      .set('Cookie', ownerCookie)
      .send({ ingredientId: moukaId, countedQty: 12000, note: 'Inventura' })
      .expect(201);
    expect(response.body.stock).toBe(12000);

    const movements = await request(app.getHttpServer())
      .get(`/api/t/${slug}/stock/movements?ingredientId=${moukaId}&from=2026-12-01&to=2026-12-01`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const adjustment = movements.body.find(
      (item: { type: string; note: string }) => item.type === 'ADJUSTMENT' && item.note === 'Inventura',
    );
    expect(adjustment.quantity).toBe(12000 - 30000);
  });

  it('posts a write-off', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/stock/write-offs`)
      .set('Cookie', bakerCookie)
      .send({ ingredientId: moukaId, quantity: 500, note: 'Přepad' })
      .expect(201);
    expect(response.body.stock).toBe(11500);
  });

  it('creates a draft order proposal when a cycle closes', async () => {
    const cycles = app.get(CyclesService);
    await cycles.ensureDueCyclesClosed(tenantId);

    const list = await request(app.getHttpServer())
      .get(`/api/t/${slug}/purchase-orders?from=2026-12-01&to=2026-12-02`)
      .set('Cookie', bakerCookie)
      .expect(200);
    const summary = list.body.find((item: { deliveryDate: string }) => item.deliveryDate === '2026-12-02');
    expect(summary).toBeDefined();
    expect(summary.status).toBe('DRAFT');
    orderId = summary.id;

    const detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/purchase-orders/${orderId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.lines.length).toBeGreaterThan(0);
    for (const line of detail.body.lines) {
      expect(line.explanation.startsWith('Potřeba')).toBe(true);
    }
    const total = detail.body.lines.reduce(
      (sum: number, line: { lineTotalHalers: number }) => sum + line.lineTotalHalers,
      0,
    );
    expect(detail.body.totalHalers).toBe(total);
    expect(detail.body.supplierEmail).toBe('objednavky@zrnko.example');
    expect(detail.body.emailText.length).toBeGreaterThan(0);
  });

  it('edits packs of a draft order and recomputes totals', async () => {
    const before = await request(app.getHttpServer())
      .get(`/api/t/${slug}/purchase-orders/${orderId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const line = before.body.lines[0];
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/purchase-orders/${orderId}/lines`)
      .set('Cookie', ownerCookie)
      .send({ lines: [{ lineId: line.id, packs: line.packs + 1 }] })
      .expect(200);
    const updated = response.body.lines.find((item: { id: string }) => item.id === line.id);
    expect(updated.packs).toBe(line.packs + 1);
    expect(updated.quantity).toBe((line.packs + 1) * line.packSize);
    expect(response.body.totalHalers).toBe(before.body.totalHalers + line.packPriceHalers);
  });

  it('serves the order as a CSV attachment with a BOM and header', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/purchase-orders/${orderId}/csv`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toBe('attachment; filename="objednavka-2026-12-02.csv"');
    expect(response.text.startsWith('\uFEFFkod;nazev;mnozstvi;jednotka;baleni;pocet_baleni;cena_baleni_kc;cena_celkem_kc')).toBe(
      true,
    );
  });

  it('sends the order to the supplier', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/purchase-orders/${orderId}/send`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(201);
    expect(response.body.status).toBe('SENT');
    expect(response.body.sentAt).not.toBeNull();

    const outbox = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.kind, 'orderToSupplier')));
    const mail = outbox.find((row) => row.relatedId === orderId);
    expect(mail).toBeDefined();
    expect(mail!.toAddress).toBe('objednavky@zrnko.example');
  });

  it('receives the order with default quantities and records receipts', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/purchase-orders/${orderId}/receive`)
      .set('Cookie', bakerCookie)
      .send({})
      .expect(201);
    expect(response.body.status).toBe('RECEIVED');
    expect(response.body.receivedAt).not.toBeNull();
    for (const line of response.body.lines) {
      expect(line.receivedQty).toBe(line.quantity);
    }
    const receipts = await db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.tenantId, tenantId),
          eq(stockMovements.type, 'RECEIPT'),
          eq(stockMovements.reference, `order:${orderId}`),
        ),
      );
    expect(receipts).toHaveLength(response.body.lines.length);
  });

  it('posts consumption once for a closed cycle', async () => {
    clock.setOverride(new Date('2026-12-01T15:00:00+01:00'));
    const consumption = app.get(ConsumptionService);
    expect(await consumption.postConsumption(tenantId, '2026-12-01')).toBe(true);
    const first = await db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.tenantId, tenantId),
          eq(stockMovements.type, 'CONSUMPTION'),
          eq(stockMovements.reference, 'cycle:2026-12-01'),
        ),
      );
    expect(first.length).toBeGreaterThan(0);

    expect(await consumption.postConsumption(tenantId, '2026-12-01')).toBe(false);
    const second = await db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.tenantId, tenantId),
          eq(stockMovements.type, 'CONSUMPTION'),
          eq(stockMovements.reference, 'cycle:2026-12-01'),
        ),
      );
    expect(second).toHaveLength(first.length);

    const postings = await db
      .select()
      .from(consumptionPostings)
      .where(
        and(
          eq(consumptionPostings.tenantId, tenantId),
          eq(consumptionPostings.cycleDeliveryDate, '2026-12-01'),
        ),
      );
    expect(postings).toHaveLength(1);
  });

  it('refuses to send an order without a supplier e-mail', async () => {
    const fresh = await createSeededTenant(db);
    const cookie = await login(app, fresh.slug, 'majitel@kosile.example', password);
    await app.get(CyclesService).closeCycle(fresh.tenantId, '2026-12-02', null);
    await db
      .update(tenantSettings)
      .set({ supplierEmail: '' })
      .where(eq(tenantSettings.tenantId, fresh.tenantId));
    const orderRows = await db
      .select()
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.tenantId, fresh.tenantId),
          eq(purchaseOrders.deliveryDate, '2026-12-02'),
        ),
      );
    const response = await request(app.getHttpServer())
      .post(`/api/t/${fresh.slug}/purchase-orders/${orderRows[0].id}/send`)
      .set('Cookie', cookie)
      .send({})
      .expect(422);
    expect(response.body.error.details.some((item: { code: string }) => item.code === 'SUPPLIER_EMAIL_MISSING')).toBe(
      true,
    );
    const after = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, orderRows[0].id));
    expect(after[0].status).toBe('DRAFT');
  });

  it('sends the order reminder once to the owner', async () => {
    clock.setOverride(new Date('2026-12-02T17:00:00+01:00'));
    const cycles = app.get(CyclesService);
    await cycles.closeCycle(tenantId, '2026-12-03', null);
    const orders = await db
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, '2026-12-03')));
    const order = orders[0];
    expect(order.status).toBe('DRAFT');

    const reminders = app.get(RemindersService);
    const sent = await reminders.sendDue(tenantId);
    expect(sent).toBeGreaterThan(0);

    const outbox = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.kind, 'orderReminder')));
    const mail = outbox.find((row) => row.relatedId === order.id);
    expect(mail).toBeDefined();
    expect(mail!.toAddress).toBe('majitel@kosile.example');

    const updatedRows = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, order.id));
    expect(updatedRows[0].reminderSentAt).not.toBeNull();

    const before = outbox.length;
    await reminders.sendDue(tenantId);
    const after = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.kind, 'orderReminder')));
    expect(after).toHaveLength(before);
  });
});
