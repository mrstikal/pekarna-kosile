import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { productPriceHistory } from '@bakery/db';
import { eq } from 'drizzle-orm';
import { ClockService } from '../src/common/clock.service';
import { login } from './helpers/auth';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant, insertOperationsFixture } from './helpers/fixtures';
import { createTestApp } from './helpers/app';

describe('catalog products and public catalog', () => {
  const db = getTestDb();
  let app: INestApplication;
  let slug: string;
  let ownerCookie: string;
  let ops: Record<string, string>;
  let waveIds: Record<string, string>;
  let ingredientId: string;
  let productId: string;

  const ingredientBody = {
    code: 'MOUKA_P',
    name: 'Mouka pšeničná',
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

  const productBody = {
    code: 'ROHLIK_TEST',
    name: 'Rohlík testovací',
    category: 'ROLLS',
    description: 'Testovací rohlík',
    weightG: 43,
    priceHalers: 590,
    vatPermille: 120,
    bakeProgramId: '',
    piecesPerUnit: 22,
    laborSeconds: 10,
    prepLaborSeconds: 0,
    prepDayBefore: false,
    isBasic: true,
    fillUpAllowed: true,
    onlineReservable: true,
    seasonFrom: null as string | null,
    seasonTo: null as string | null,
    sortOrder: 90,
    isActive: true,
    lines: [] as { componentType: 'INGREDIENT' | 'INTERMEDIATE'; componentId: string; quantity: number }[],
    waveIds: [] as string[],
    defaults: [] as { weekday: number; waveId: string; quantity: number }[],
  };

  beforeAll(async () => {
    app = await createTestApp();
    const tenant = await createBareTenant(db, {
      users: [{ email: 'owner@products.example', role: 'OWNER', displayName: 'Majitel' }],
    });
    slug = tenant.slug;
    ops = await insertOperationsFixture(db, tenant.tenant.id);
    waveIds = Object.fromEntries(tenant.waves.map((wave) => [wave.code, wave.id]));
    app.get(ClockService).setOverride(new Date('2026-12-01T09:30:00+01:00'));
    ownerCookie = await login(app, slug, 'owner@products.example', 'Test1234!');

    const ingredient = await request(app.getHttpServer())
      .post(`/api/t/${slug}/ingredients`)
      .set('Cookie', ownerCookie)
      .send(ingredientBody)
      .expect(201);
    ingredientId = ingredient.body.id;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  function body(overrides: Record<string, unknown> = {}) {
    return {
      ...productBody,
      bakeProgramId: ops.P_ROT_BILE,
      lines: [{ componentType: 'INGREDIENT', componentId: ingredientId, quantity: 100 }],
      waveIds: [waveIds.RANNI, waveIds.DOPOLEDNI],
      defaults: [
        { weekday: 2, waveId: waveIds.RANNI, quantity: 175 },
        { weekday: 2, waveId: waveIds.DOPOLEDNI, quantity: 75 },
      ],
      ...overrides,
    };
  }

  it('creates a product with waves, defaults, allergens and material cost', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/products`)
      .set('Cookie', ownerCookie)
      .send(body())
      .expect(201);
    productId = response.body.id;
    expect(response.body.allergens).toEqual([1]);
    expect(response.body.materialCostHalers).toBe(115);
    expect(response.body.waveIds).toHaveLength(2);
    expect(response.body.defaults).toHaveLength(2);
    expect(response.body.lines[0].componentName).toBe('Mouka pšeničná');
  });

  it('rejects a zero product price', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/products`)
      .set('Cookie', ownerCookie)
      .send(body({ code: 'ROHLIK_ZERO', priceHalers: 0 }))
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects defaults for a wave outside waveIds', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/products`)
      .set('Cookie', ownerCookie)
      .send(
        body({
          code: 'ROHLIK_BAD',
          waveIds: [waveIds.RANNI],
          defaults: [{ weekday: 2, waveId: waveIds.POLEDNI, quantity: 10 }],
        }),
      )
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('writes one price history row per day when the price changes', async () => {
    await request(app.getHttpServer())
      .put(`/api/t/${slug}/products/${productId}`)
      .set('Cookie', ownerCookie)
      .send(body({ priceHalers: 690 }))
      .expect(200);

    let rows = await db.select().from(productPriceHistory).where(eq(productPriceHistory.productId, productId));
    expect(rows).toHaveLength(1);
    expect(rows[0].priceHalers).toBe(690);
    expect(rows[0].validFrom).toBe('2026-12-01');

    await request(app.getHttpServer())
      .put(`/api/t/${slug}/products/${productId}`)
      .set('Cookie', ownerCookie)
      .send(body({ priceHalers: 750 }))
      .expect(200);

    rows = await db.select().from(productPriceHistory).where(eq(productPriceHistory.productId, productId));
    expect(rows).toHaveLength(1);
    expect(rows[0].priceHalers).toBe(750);
  });

  it('rejects duplicate defaults for the same weekday and wave', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/products`)
      .set('Cookie', ownerCookie)
      .send(
        body({
          code: 'ROHLIK_DUP',
          defaults: [
            { weekday: 2, waveId: waveIds.RANNI, quantity: 10 },
            { weekday: 2, waveId: waveIds.RANNI, quantity: 20 },
          ],
        }),
      )
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a season with only one bound', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/products`)
      .set('Cookie', ownerCookie)
      .send(body({ code: 'ROHLIK_SEASON', seasonFrom: '11-15', seasonTo: null }))
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('hides inactive and non-online products from the public catalog', async () => {
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/products`)
      .set('Cookie', ownerCookie)
      .send(body({ code: 'ROHLIK_OFF', isActive: false }))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/products`)
      .set('Cookie', ownerCookie)
      .send(body({ code: 'ROHLIK_NET', onlineReservable: false }))
      .expect(201);

    const response = await request(app.getHttpServer()).get(`/api/t/${slug}/public/catalog`).expect(200);
    const codes = response.body.map((item: { code: string }) => item.code);
    expect(codes).toContain('ROHLIK_TEST');
    expect(codes).not.toContain('ROHLIK_OFF');
    expect(codes).not.toContain('ROHLIK_NET');
    const product = response.body.find((item: { code: string }) => item.code === 'ROHLIK_TEST');
    expect(product.allergens).toEqual([1]);
    expect(product.materialCostHalers).toBeUndefined();
  });

  it('returns all 14 allergens to a logged-in user', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/allergens`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body).toHaveLength(14);
  });
});
