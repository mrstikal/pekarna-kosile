import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import {
  bakePrograms,
  customers,
  pickupSlots,
  planItems,
  products,
  reservations,
  resources,
  standingOrders,
  tenants,
  waves,
} from '@bakery/db';
import { closeTestDb, getTestDb } from './helpers/db';

const E05_TABLES = [
  'reservations',
  'reservation_lines',
  'reservation_events',
  'standing_orders',
  'standing_order_lines',
  'standing_order_conflicts',
  'order_cycles',
  'plan_items',
  'production_days',
  'walkin_overrides',
  'plan_task_checks',
  'day_closure_lines',
  'stock_movements',
  'consumption_postings',
  'purchase_orders',
  'purchase_order_lines',
  'overhead_entries',
  'email_outbox',
  'job_runs',
  'demo_resets',
];

describe('database schema part 2', () => {
  const db = getTestDb();

  let tenantId: string;
  let customerId: string;
  let slotId: string;
  let productId: string;
  let waveId: string;

  beforeAll(async () => {
    const [tenant] = await db
      .insert(tenants)
      .values({ slug: `t-${randomUUID().slice(0, 8)}`, name: 'Schema two' })
      .returning();
    tenantId = tenant.id;

    const [customer] = await db
      .insert(customers)
      .values({ tenantId, name: 'Zákazník', phone: '+420777123456', searchText: 'zakaznik' })
      .returning();
    customerId = customer.id;

    const [slot] = await db.insert(pickupSlots).values({ tenantId, startMinute: 420, endMinute: 540, sortOrder: 1 }).returning();
    slotId = slot.id;

    const [resource] = await db
      .insert(resources)
      .values({ tenantId, code: 'OVEN1', name: 'Pec', kind: 'OVEN', capacityUnits: 16, cycleMinutes: 20, sortOrder: 1 })
      .returning();
    const [program] = await db
      .insert(bakePrograms)
      .values({ tenantId, code: 'CHLEB', name: 'Chléb', resourceId: resource.id, cycleMinutes: 60, sortOrder: 1 })
      .returning();
    const [wave] = await db
      .insert(waves)
      .values({ tenantId, code: 'RANNI', name: 'Ranní', startMinute: 210, ovenStartMinute: 255, readyMinute: 405, sortOrder: 1 })
      .returning();
    waveId = wave.id;
    const [product] = await db
      .insert(products)
      .values({
        tenantId,
        code: 'CHLEB_KOSILE',
        name: 'Chléb Košile',
        category: 'BREAD',
        weightG: 900,
        priceHalers: 5900,
        bakeProgramId: program.id,
        piecesPerUnit: 8,
        laborSeconds: 60,
        sortOrder: 1,
      })
      .returning();
    productId = product.id;
  });

  afterAll(async () => {
    await closeTestDb();
  });

  function reservationValues(overrides?: { standingOrderId?: string | null }) {
    return {
      tenantId,
      customerId,
      date: '2026-12-01',
      slotId,
      channel: 'PHONE',
      totalHalers: 5900,
      standingOrderId: overrides?.standingOrderId ?? null,
    };
  }

  it('has every E05 table', async () => {
    const result = await db.execute(
      sql`select table_name from information_schema.tables where table_schema = 'public'`,
    );
    const names = new Set((result.rows as { table_name: string }[]).map((row) => row.table_name));
    for (const table of E05_TABLES) {
      expect(names.has(table)).toBe(true);
    }
  });

  it('assigns increasing reservation numbers', async () => {
    const [first] = await db.insert(reservations).values(reservationValues()).returning();
    const [second] = await db.insert(reservations).values(reservationValues()).returning();
    expect(second.number).toBeGreaterThan(first.number);
  });

  it('rejects two reservations of one standing order on the same date', async () => {
    const [order] = await db
      .insert(standingOrders)
      .values({ tenantId, customerId, slotId, weekdays: [1], validFrom: '2026-12-01' })
      .returning();
    await db.insert(reservations).values(reservationValues({ standingOrderId: order.id }));
    await expect(
      db.insert(reservations).values(reservationValues({ standingOrderId: order.id })),
    ).rejects.toMatchObject({ cause: { code: '23505' } });
  });

  it('accepts two walk-in reservations without a standing order on the same date', async () => {
    const [first] = await db.insert(reservations).values(reservationValues()).returning();
    const [second] = await db.insert(reservations).values(reservationValues()).returning();
    expect(first.id).not.toBe(second.id);
  });

  it('rejects a duplicate plan item for the same tenant, date, product and wave', async () => {
    const values = {
      tenantId,
      date: '2026-12-01',
      productId,
      waveId,
      reservedQty: 0,
      walkinQty: 5,
      safetyQty: 1,
      fillupQty: 0,
      plannedQty: 6,
      cycleDeliveryDate: '2026-12-01',
    };
    await db.insert(planItems).values(values);
    await expect(db.insert(planItems).values(values)).rejects.toMatchObject({ cause: { code: '23505' } });
  });
});
