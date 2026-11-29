import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ClockService } from '../src/common/clock.service';
import { login } from './helpers/auth';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant, insertOperationsFixture } from './helpers/fixtures';
import { createTestApp } from './helpers/app';

describe('catalog ingredients and intermediates', () => {
  const db = getTestDb();
  let app: INestApplication;
  let slug: string;
  let ownerCookie: string;
  let staffCookie: string;
  let ops: Record<string, string>;
  let ingredientId: string;
  let intermediateId: string;

  const ingredientBody = {
    code: 'MOUKA_TEST',
    name: 'Mouka testovací',
    unit: 'g',
    packSize: 25000,
    packPriceHalers: 28750,
    minOrderPacks: 1,
    safetyStock: 1000,
    allergens: [1],
    storage: 'DRY',
    isPurchased: true,
    isActive: true,
  };

  beforeAll(async () => {
    app = await createTestApp();
    const tenant = await createBareTenant(db, {
      users: [
        { email: 'owner@catalog.example', role: 'OWNER', displayName: 'Majitel' },
        { email: 'staff@catalog.example', role: 'STAFF', displayName: 'Prodavačka' },
      ],
    });
    slug = tenant.slug;
    ops = await insertOperationsFixture(db, tenant.tenant.id);
    app.get(ClockService).setOverride(new Date('2026-12-01T09:30:00+01:00'));
    ownerCookie = await login(app, slug, 'owner@catalog.example', 'Test1234!');
    staffCookie = await login(app, slug, 'staff@catalog.example', 'Test1234!');
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('creates, lists, gets and updates an ingredient', async () => {
    const created = await request(app.getHttpServer())
      .post(`/api/t/${slug}/ingredients`)
      .set('Cookie', ownerCookie)
      .send(ingredientBody)
      .expect(201);
    ingredientId = created.body.id;
    expect(created.body.unitPriceHalers).toBeCloseTo(1.15, 10);
    expect(created.body.allergens).toEqual([1]);

    const list = await request(app.getHttpServer())
      .get(`/api/t/${slug}/ingredients`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(list.body.map((item: { code: string }) => item.code)).toContain('MOUKA_TEST');

    const detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/ingredients/${ingredientId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.history).toEqual([{ validFrom: '2026-12-01', packPriceHalers: 28750 }]);

    const updated = await request(app.getHttpServer())
      .put(`/api/t/${slug}/ingredients/${ingredientId}`)
      .set('Cookie', ownerCookie)
      .send({ ...ingredientBody, name: 'Mouka testovací II', safetyStock: 2000 })
      .expect(200);
    expect(updated.body.name).toBe('Mouka testovací II');
    expect(updated.body.safetyStock).toBe(2000);
  });

  it('rejects a duplicate code', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/ingredients`)
      .set('Cookie', ownerCookie)
      .send(ingredientBody)
      .expect(409);
    expect(response.body.error.code).toBe('CODE_TAKEN');
  });

  it('rejects a unit change', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/ingredients/${ingredientId}`)
      .set('Cookie', ownerCookie)
      .send({ ...ingredientBody, unit: 'ml' })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('recomputes the current price from the newest row valid up to today', async () => {
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/ingredients/${ingredientId}/price`)
      .set('Cookie', ownerCookie)
      .send({ packPriceHalers: 30000, validFrom: '2026-11-21' })
      .expect(201);

    let detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/ingredients/${ingredientId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.packPriceHalers).toBe(28750);
    expect(detail.body.history).toHaveLength(2);

    await request(app.getHttpServer())
      .post(`/api/t/${slug}/ingredients/${ingredientId}/price`)
      .set('Cookie', ownerCookie)
      .send({ packPriceHalers: 40000, validFrom: '2026-12-01' })
      .expect(201);

    detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/ingredients/${ingredientId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.packPriceHalers).toBe(40000);
  });

  it('rejects a future validFrom', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/ingredients/${ingredientId}/price`)
      .set('Cookie', ownerCookie)
      .send({ packPriceHalers: 41000, validFrom: '2026-12-05' })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('creates an intermediate with resolved component names', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/intermediates`)
      .set('Cookie', ownerCookie)
      .send({
        code: 'T_TEST',
        name: 'Těsto testovací',
        kind: 'DOUGH',
        yieldG: 1000,
        mixerResourceId: ops.MIX_SPIRAL,
        isActive: true,
        lines: [{ componentType: 'INGREDIENT', componentId: ingredientId, quantity: 500 }],
      })
      .expect(201);
    intermediateId = response.body.id;
    expect(response.body.lines).toHaveLength(1);
    expect(response.body.lines[0]).toMatchObject({
      componentType: 'INGREDIENT',
      componentId: ingredientId,
      componentCode: 'MOUKA_TEST',
      componentName: 'Mouka testovací II',
      unit: 'g',
      quantity: 500,
    });
  });

  it('rejects an intermediate that contains itself', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/intermediates/${intermediateId}`)
      .set('Cookie', ownerCookie)
      .send({
        code: 'T_TEST',
        name: 'Těsto testovací',
        kind: 'DOUGH',
        yieldG: 1000,
        mixerResourceId: ops.MIX_SPIRAL,
        isActive: true,
        lines: [{ componentType: 'INTERMEDIATE', componentId: intermediateId, quantity: 100 }],
      })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(expect.arrayContaining([expect.stringContaining('cyklus')]));
  });

  it('writes price history when the update changes the price', async () => {
    await request(app.getHttpServer())
      .put(`/api/t/${slug}/ingredients/${ingredientId}`)
      .set('Cookie', ownerCookie)
      .send({ ...ingredientBody, name: 'Mouka testovací II', packPriceHalers: 42000 })
      .expect(200);

    let detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/ingredients/${ingredientId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.packPriceHalers).toBe(42000);
    expect(detail.body.history).toEqual(
      expect.arrayContaining([{ validFrom: '2026-12-01', packPriceHalers: 42000 }]),
    );

    await request(app.getHttpServer())
      .post(`/api/t/${slug}/ingredients/${ingredientId}/price`)
      .set('Cookie', ownerCookie)
      .send({ packPriceHalers: 30000, validFrom: '2026-11-20' })
      .expect(201);

    detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/ingredients/${ingredientId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.packPriceHalers).toBe(42000);
  });

  it('rejects a malformed id with a client error', async () => {
    await request(app.getHttpServer())
      .get(`/api/t/${slug}/ingredients/not-a-uuid`)
      .set('Cookie', ownerCookie)
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/t/${slug}/intermediates/not-a-uuid`)
      .set('Cookie', ownerCookie)
      .expect(400);
  });

  it('forbids a STAFF user', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/ingredients`)
      .set('Cookie', staffCookie)
      .expect(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});
