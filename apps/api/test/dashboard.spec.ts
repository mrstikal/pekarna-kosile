import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import { ingredients } from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('dashboard', () => {
  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let slug: string;
  let tenantId: string;
  let ownerCookie: string;
  let staffCookie: string;

  const password = 'Kosile2026!';

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    clock.setOverride(new Date('2026-12-01T16:30:00+01:00'));
    const seeded = await createSeededTenant(db);
    slug = seeded.slug;
    tenantId = seeded.tenantId;
    ownerCookie = await login(app, slug, 'majitel@kosile.example', password);
    staffCookie = await login(app, slug, 'prodavacka@kosile.example', password);
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('returns every dashboard block with four slots and twelve weeks', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/dashboard`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body.today).toBeDefined();
    expect(response.body.tomorrow).toBeDefined();
    expect(response.body.lowStock).toBeDefined();
    expect(response.body.pricing).toBeDefined();
    expect(response.body.alerts).toBeDefined();
    expect(response.body.channels).toBeDefined();
    expect(response.body.today.slots).toHaveLength(4);
    expect(response.body.channels).toHaveLength(12);
    expect(response.body.tomorrow.date).toBe('2026-12-02');
    expect(response.body.pricing.top.length).toBeLessThanOrEqual(5);
  });

  it('shows the draft order for tomorrow with the remaining minutes to the deadline', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/dashboard`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body.order).not.toBeNull();
    expect(response.body.order.deliveryDate).toBe('2026-12-02');
    expect(response.body.order.status).toBe('DRAFT');
    expect(response.body.order.minutesToDeadline).toBe(90);
  });

  it('lists a purchased ingredient after it drops below the safety stock', async () => {
    const rows = await db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.code, 'MAK')));
    const mak = rows[0];
    const quantity = 2 * mak.safetyStock + 1;
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/stock/write-offs`)
      .set('Cookie', ownerCookie)
      .send({ ingredientId: mak.id, quantity, note: 'Zkouška' })
      .expect(201);

    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/dashboard`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const codes = response.body.lowStock.map((row: { code: string }) => row.code);
    expect(codes).toContain('MAK');
  });

  it('forbids STAFF', async () => {
    await request(app.getHttpServer())
      .get(`/api/t/${slug}/dashboard`)
      .set('Cookie', staffCookie)
      .expect(403);
  });
});
