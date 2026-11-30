import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import { ingredientPriceHistory, ingredients, overheadEntries, productPriceHistory, products } from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('costing and pricing', () => {
  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let slug: string;
  let tenantId: string;
  let ownerCookie: string;
  let masloId: string;
  let loupakId: string;

  const password = 'Kosile2026!';

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    clock.setOverride(new Date('2026-12-01T16:30:00+01:00'));
    const seeded = await createSeededTenant(db);
    slug = seeded.slug;
    tenantId = seeded.tenantId;
    ownerCookie = await login(app, slug, 'majitel@kosile.example', password);

    const ingredientRows = await db.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));
    masloId = ingredientRows.find((row) => row.code === 'MASLO')!.id;
    const productRows = await db.select().from(products).where(eq(products.tenantId, tenantId));
    loupakId = productRows.find((row) => row.code === 'LOUPAK')!.id;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('uses December as the rate month and returns priced rows sorted by margin', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/pricing`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body.ratesAvailable).toBe(true);
    expect(response.body.rateMonth).toBe('2026-12');
    expect(response.body.rates.laborMinutes).toBeGreaterThan(0);
    expect(response.body.products.length).toBeGreaterThan(0);
    for (const row of response.body.products) {
      expect(row.costHalers).toBeGreaterThan(0);
      if (row.recommendedPriceHalers < 2000) {
        expect(row.recommendedPriceHalers % 100).toBe(90);
      } else {
        expect(row.recommendedPriceHalers % 100).toBe(0);
      }
    }
    const margins = response.body.products.map((row: { marginPermille: number }) => row.marginPermille);
    expect([...margins].sort((a, b) => a - b)).toEqual(margins);
  });

  it('simulates a butter price increase without storing it', async () => {
    const before = await request(app.getHttpServer())
      .get(`/api/t/${slug}/pricing`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const croissantBefore = before.body.products.find((row: { code: string }) => row.code === 'CROISSANT');
    const masloRows = await db.select().from(ingredients).where(eq(ingredients.id, masloId));
    const override = Math.round(masloRows[0].packPriceHalers * 1.2);

    const simulation = await request(app.getHttpServer())
      .post(`/api/t/${slug}/pricing/simulate`)
      .set('Cookie', ownerCookie)
      .send({ ingredients: [{ ingredientId: masloId, packPriceHalers: override }] })
      .expect(201);
    const croissant = simulation.body.products.find((row: { code: string }) => row.code === 'CROISSANT');
    expect(croissant).toBeDefined();
    expect(croissant.simulated.materialHalers).toBeGreaterThan(croissant.current.materialHalers);

    const after = await request(app.getHttpServer())
      .get(`/api/t/${slug}/pricing`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const croissantAfter = after.body.products.find((row: { code: string }) => row.code === 'CROISSANT');
    expect(croissantAfter.materialHalers).toBe(croissantBefore.materialHalers);
    const priceRows = await db.select().from(ingredients).where(eq(ingredients.id, masloId));
    expect(priceRows[0].packPriceHalers).toBe(masloRows[0].packPriceHalers);
    const history = await db
      .select()
      .from(ingredientPriceHistory)
      .where(eq(ingredientPriceHistory.ingredientId, masloId));
    expect(history.every((row) => row.packPriceHalers !== override)).toBe(true);
  });

  it('applies a new retail price and records the history row', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/products/${loupakId}/apply-price`)
      .set('Cookie', ownerCookie)
      .send({ priceHalers: 4500 })
      .expect(201);
    expect(response.body.priceHalers).toBe(4500);

    const rows = await db.select().from(products).where(eq(products.id, loupakId));
    expect(rows[0].priceHalers).toBe(4500);
    const history = await db
      .select()
      .from(productPriceHistory)
      .where(
        and(
          eq(productPriceHistory.tenantId, tenantId),
          eq(productPriceHistory.productId, loupakId),
          eq(productPriceHistory.validFrom, '2026-12-01'),
        ),
      );
    expect(history).toHaveLength(1);
    expect(history[0].priceHalers).toBe(4500);
  });

  it('rejects applying a zero product price', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/products/${loupakId}/apply-price`)
      .set('Cookie', ownerCookie)
      .send({ priceHalers: 0 })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('reports unavailable rates when no overheads remain', async () => {
    await db.delete(overheadEntries).where(eq(overheadEntries.tenantId, tenantId));
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/pricing`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body.ratesAvailable).toBe(false);
    expect(response.body.message).toBe('Pro výpočet sazeb chybí data o režii nebo výrobě.');
    expect(response.body.products).toHaveLength(0);
  });
});
