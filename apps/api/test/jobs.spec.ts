import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import { customers, emailOutbox, orderCycles, products, purchaseOrders, reservations, stockMovements } from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { JobsService } from '../src/jobs/jobs.service';
import { JobRunsService } from '../src/jobs/job-runs.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('scheduled jobs', () => {
  jest.setTimeout(120_000);

  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let jobs: JobsService;
  let slug: string;
  let tenantId: string;
  let ownerCookie: string;
  let slot9: string;
  let rohlikId: string;

  const password = 'Kosile2026!';

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    jobs = app.get(JobsService);
    clock.setOverride(new Date('2026-12-01T09:30:00+01:00'));
    const seeded = await createSeededTenant(db);
    slug = seeded.slug;
    tenantId = seeded.tenantId;
    ownerCookie = await login(app, slug, 'majitel@kosile.example', password);
    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.code, 'ROHLIK')));
    rohlikId = productRows[0].id;
    const meta = await request(app.getHttpServer()).get(`/api/t/${slug}/meta`).expect(200);
    slot9 = meta.body.slots[1].id;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('runs cycles, no-shows, consumption, reminders and standing orders once', async () => {
    clock.setOverride(new Date('2026-12-01T09:30:00+01:00'));
    const first = await jobs.runTick();
    expect(first).toHaveProperty('cycles');
    expect(first).toHaveProperty('standingOrders');
    expect(first.cycles).toBeGreaterThanOrEqual(1);
    const ownCycles = await db
      .select()
      .from(orderCycles)
      .where(
        and(eq(orderCycles.tenantId, tenantId), eq(orderCycles.deliveryDate, '2026-12-01')),
      );
    expect(ownCycles).toHaveLength(1);
    const standing = await db
      .select()
      .from(reservations)
      .where(and(eq(reservations.tenantId, tenantId), eq(reservations.channel, 'STANDING')));
    expect(standing.length).toBeGreaterThan(0);
    const second = await jobs.runTick();
    expect(second.cycles).toBe(0);
    const standingAgain = await db
      .select()
      .from(reservations)
      .where(and(eq(reservations.tenantId, tenantId), eq(reservations.channel, 'STANDING')));
    expect(standingAgain).toHaveLength(standing.length);

    const customerRows = await db
      .select()
      .from(customers)
      .where(eq(customers.tenantId, tenantId))
      .limit(1);
    const created = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: customerRows[0].id,
        date: '2026-12-01',
        slotId: slot9,
        lines: [{ productId: rohlikId, quantity: 1 }],
      })
      .expect(201);

    clock.setOverride(new Date('2026-12-01T11:31:00+01:00'));
    await jobs.runTick();
    const noShowRows = await db.select().from(reservations).where(eq(reservations.id, created.body.id));
    expect(noShowRows[0].status).toBe('NO_SHOW');

    clock.setOverride(new Date('2026-12-01T15:00:00+01:00'));
    await jobs.runTick();
    const consumption = await db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.tenantId, tenantId),
          eq(stockMovements.type, 'CONSUMPTION'),
          eq(stockMovements.reference, 'cycle:2026-12-01'),
        ),
      );
    expect(consumption.length).toBeGreaterThan(0);

    clock.setOverride(new Date('2026-12-01T16:00:00+01:00'));
    await jobs.runTick();
    const orders = await db
      .select()
      .from(purchaseOrders)
      .where(
        and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.deliveryDate, '2026-12-02')),
      );
    expect(orders[0]).toBeDefined();
    expect(orders[0].status).toBe('DRAFT');

    clock.setOverride(new Date('2026-12-01T17:00:00+01:00'));
    await jobs.runTick();
    await jobs.runTick();
    const reminders = await db
      .select()
      .from(emailOutbox)
      .where(
        and(
          eq(emailOutbox.tenantId, tenantId),
          eq(emailOutbox.kind, 'orderReminder'),
          eq(emailOutbox.relatedId, orders[0].id),
        ),
      );
    expect(reminders).toHaveLength(1);
  });

  it('retries a once-guarded task after the callback fails', async () => {
    const runs = app.get(JobRunsService);
    await expect(
      runs.once(tenantId, 'test:retry', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    let ran = false;
    const retried = await runs.once(tenantId, 'test:retry', async () => {
      ran = true;
    });
    expect(retried).toBe(true);
    expect(ran).toBe(true);

    let ranAgain = false;
    const skipped = await runs.once(tenantId, 'test:retry', async () => {
      ranAgain = true;
    });
    expect(skipped).toBe(false);
    expect(ranAgain).toBe(false);
  });
});
