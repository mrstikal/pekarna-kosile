import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq, sql } from 'drizzle-orm';
import { customers, ingredientPriceHistory, ingredients, users } from '@bakery/db';
import { login } from './helpers/auth';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';
import { createTestApp } from './helpers/app';
import { importMasterData } from '../src/seed/import-master-data';

describe('master data import', () => {
  const db = getTestDb();
  let app: INestApplication;
  let tenantId: string;
  let slug: string;

  beforeAll(async () => {
    app = await createTestApp();
    const seeded = await createSeededTenant(db);
    tenantId = seeded.tenantId;
    slug = seeded.slug;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  async function countRows(tableName: string): Promise<number> {
    const result = await db.execute(
      sql`select count(*)::int as count from ${sql.identifier(tableName)} where tenant_id = ${tenantId}`,
    );
    return (result.rows[0] as { count: number }).count;
  }

  it('imports the expected number of rows', async () => {
    expect(await countRows('products')).toBe(28);
    expect(await countRows('ingredients')).toBe(36);
    expect(await countRows('intermediates')).toBe(17);
    expect(await countRows('recipe_lines')).toBe(162);
    expect(await countRows('product_waves')).toBe(37);
    expect(await countRows('product_defaults')).toBe(222);
    expect(await countRows('resources')).toBe(11);
    expect(await countRows('bake_programs')).toBe(7);
    expect(await countRows('waves')).toBe(3);
    expect(await countRows('pickup_slots')).toBe(4);
    expect(await countRows('shifts')).toBe(11);
    expect(await countRows('customers')).toBe(10);
    expect(await countRows('users')).toBe(7);
    expect(await countRows('standing_orders')).toBe(8);
    expect(await countRows('standing_order_lines')).toBe(22);
    expect(await countRows('overhead_entries')).toBe(24);
    expect(await countRows('stock_movements')).toBe(35);
    expect(await countRows('ingredient_price_history')).toBe(38);
  });

  it('imports the butter price history and current price', async () => {
    const [maslo] = await db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.code, 'MASLO')));
    expect(maslo.packPriceHalers).toBe(109500);

    const history = await db
      .select()
      .from(ingredientPriceHistory)
      .where(and(eq(ingredientPriceHistory.tenantId, tenantId), eq(ingredientPriceHistory.ingredientId, maslo.id)));
    const byDate = new Map(history.map((row) => [row.validFrom, row.packPriceHalers]));
    expect(byDate.get('2026-05-15')).toBe(94500);
    expect(byDate.get('2026-11-10')).toBe(109500);
  });

  it('serves products with computed allergens and material cost', async () => {
    const cookie = await login(app, slug, 'majitel@kosile.example', 'Kosile2026!');
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/products`)
      .set('Cookie', cookie)
      .expect(200);
    const byCode = new Map(response.body.map((item: { code: string }) => [item.code, item]));

    const kobliha = byCode.get('KOBLIHA') as { allergens: number[] };
    expect(kobliha.allergens).toEqual([1, 3, 7]);

    const rohlik = byCode.get('ROHLIK') as { materialCostHalers: number };
    expect(rohlik.materialCostHalers).toBeGreaterThanOrEqual(40);
    expect(rohlik.materialCostHalers).toBeLessThanOrEqual(55);

    const chleb = byCode.get('CHLEB_KONZUMNI') as { materialCostHalers: number };
    expect(chleb.materialCostHalers).toBeGreaterThanOrEqual(900);
    expect(chleb.materialCostHalers).toBeLessThanOrEqual(1100);
  });

  it('links the company user to its B2B customer', async () => {
    const [firma] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.email, 'firma@kosile.example')));
    expect(firma.customerId).not.toBeNull();
    const [customer] = await db.select().from(customers).where(eq(customers.id, firma.customerId!));
    expect(customer.name).toBe('Kavárna Na Rohu');
  });

  it('imports two tenants without conflicts', async () => {
    const now = new Date('2026-12-01T09:30:00+01:00');
    const result = await importMasterData(db, {
      slug: `t-${randomUUID().slice(0, 8)}`,
      today: '2026-12-01',
      now,
      stockAt: now,
    });
    expect(result.summary.products).toBe(28);
    expect(result.summary.users).toBe(7);
  });
});
