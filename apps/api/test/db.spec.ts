import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { recipeLines, tenants, tenantSettings } from '@bakery/db';
import { lockDays } from '../src/db/locks';
import { closeTestDb, getTestDb } from './helpers/db';

const E04_TABLES = [
  'tenants',
  'tenant_settings',
  'users',
  'sessions',
  'customers',
  'customer_link_requests',
  'ingredients',
  'ingredient_price_history',
  'intermediates',
  'products',
  'recipe_lines',
  'product_waves',
  'product_defaults',
  'product_price_history',
  'resources',
  'bake_programs',
  'waves',
  'pickup_slots',
  'shifts',
  'calendar_exceptions',
];

describe('database schema part 1', () => {
  const db = getTestDb();

  afterAll(async () => {
    await closeTestDb();
  });

  async function createTenant(): Promise<string> {
    const slug = `t-${randomUUID().slice(0, 8)}`;
    const [tenant] = await db.insert(tenants).values({ slug, name: 'Test bakery' }).returning();
    return tenant.id;
  }

  it('has every E04 table', async () => {
    const result = await db.execute(
      sql`select table_name from information_schema.tables where table_schema = 'public'`,
    );
    const names = new Set((result.rows as { table_name: string }[]).map((row) => row.table_name));
    for (const table of E04_TABLES) {
      expect(names.has(table)).toBe(true);
    }
  });

  it('applies tenant_settings defaults', async () => {
    const tenantId = await createTenant();
    await db.insert(tenantSettings).values({ tenantId });
    const rows = await db.select().from(tenantSettings).where(sql`${tenantSettings.tenantId} = ${tenantId}`);
    expect(rows).toHaveLength(1);
    expect(rows[0].openWeekdays).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rows[0].planCutoffMinute).toBe(960);
  });

  it('lockDays resolves inside a transaction', async () => {
    const tenantId = await createTenant();
    await expect(
      db.transaction(async (tx) => {
        await lockDays(tx, tenantId, ['2026-12-02', '2026-12-01', '2026-12-01']);
      }),
    ).resolves.toBeUndefined();
  });

  it('deleting a tenant cascades to tenant_settings', async () => {
    const tenantId = await createTenant();
    await db.insert(tenantSettings).values({ tenantId });
    await db.delete(tenants).where(sql`${tenants.id} = ${tenantId}`);
    const remaining = await db.select().from(tenantSettings).where(sql`${tenantSettings.tenantId} = ${tenantId}`);
    expect(remaining).toHaveLength(0);
  });

  it('rejects a recipe line with component_type INGREDIENT and no ingredient', async () => {
    const tenantId = await createTenant();
    await expect(
      db.insert(recipeLines).values({
        tenantId,
        ownerType: 'PRODUCT',
        ownerId: randomUUID(),
        componentType: 'INGREDIENT',
        ingredientId: null,
        intermediateId: null,
        quantity: 100,
        sortOrder: 1,
      }),
    ).rejects.toMatchObject({ cause: { code: '23514' } });
  });
});
