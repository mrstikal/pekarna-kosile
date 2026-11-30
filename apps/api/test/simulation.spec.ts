import type { INestApplication } from '@nestjs/common';
import { customers, customerLinkRequests, demoResets, emailOutbox, ingredients, planItems, productionDays, purchaseOrders, reservations, stockMovements } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, lt, sql } from 'drizzle-orm';
import { DB } from '../src/db/db.tokens';
import { ClockService } from '../src/common/clock.service';
import { MailService } from '../src/mail/mail.service';
import { simulateDemo } from '../src/seed/simulation/simulate-demo';
import { createTestApp } from './helpers/app';

jest.setTimeout(900000);

describe('demo simulation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('is deterministic and creates the demo history and stories', async () => {
    const now = new Date('2026-12-01T09:30:00+01:00');
    const first = await simulateDemo(app, now, { historyDays: 21, futureDays: 7, checks: false });
    const second = await simulateDemo(app, now, { historyDays: 21, futureDays: 7, checks: false });
    expect(second.fingerprint).toEqual(first.fingerprint);
    expect(Math.abs(app.get(ClockService).now().getTime() - Date.now())).toBeLessThan(5000);
    expect(app.get(MailService).suppressed).toBe(false);

    const db = app.get<Db>(DB);
    const resetRows = await db.select().from(demoResets);
    expect(resetRows.some((row) => row.finishedAt !== null && row.error === null)).toBe(true);
    const dbTenants = await db.execute(sql`select id from tenants where slug = 'kosile' limit 1`);
    const tenantId = (dbTenants.rows[0] as { id: string }).id;

    const tomorrow = await db
      .select({ id: reservations.id })
      .from(reservations)
      .where(and(eq(reservations.tenantId, tenantId), eq(reservations.date, '2026-12-02')))
      .limit(1);
    expect(tomorrow.length).toBeGreaterThan(0);

    const pastPlan = await db
      .select({ id: planItems.id })
      .from(planItems)
      .where(and(eq(planItems.tenantId, tenantId), lt(planItems.date, '2026-12-01')))
      .limit(1);
    expect(pastPlan.length).toBeGreaterThan(0);

    const received = await db
      .select({ id: purchaseOrders.id })
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.tenantId, tenantId),
          eq(purchaseOrders.status, 'RECEIVED'),
          lt(purchaseOrders.deliveryDate, '2026-12-01'),
        ),
      )
      .limit(1);
    expect(received.length).toBeGreaterThan(0);

    const closures = await db
      .select({ date: productionDays.date })
      .from(productionDays)
      .where(
        and(
          eq(productionDays.tenantId, tenantId),
          lt(productionDays.date, '2026-12-01'),
          sql`${productionDays.closureSubmittedAt} is not null`,
        ),
      )
      .limit(1);
    expect(closures.length).toBeGreaterThan(0);

    const ingredientRows = await db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.code, 'MAK')))
      .limit(1);
    const ingredient = ingredientRows[0];
    expect(ingredient).toBeTruthy();
    const stockRows = await db
      .select({ total: sql<string>`coalesce(sum(${stockMovements.quantity}), 0)` })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.tenantId, tenantId),
          eq(stockMovements.ingredientId, ingredient.id),
        ),
      );
    expect(Number(stockRows[0]?.total ?? 0)).toBeLessThan(ingredient.safetyStock);

    const customerRows = await db
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.tenantId, tenantId),
          eq(customers.email, 'zakaznik2@kosile.example'),
        ),
      )
      .limit(1);
    const customer = customerRows[0];
    expect(customer).toBeTruthy();
    const noShowRows = await db
      .select({ count: sql<string>`count(*)` })
      .from(reservations)
      .where(
        and(
          eq(reservations.tenantId, tenantId),
          eq(reservations.customerId, customer.id),
          eq(reservations.status, 'NO_SHOW'),
        ),
      );
    expect(Number(noShowRows[0]?.count ?? 0)).toBe(2);

    const recentMails = await db
      .select({ id: emailOutbox.id })
      .from(emailOutbox)
      .where(
        and(
          eq(emailOutbox.tenantId, tenantId),
          sql`${emailOutbox.createdAt} >= ${new Date(now.getTime() - 48 * 60 * 60 * 1000)}`,
        ),
      )
      .limit(1);
    expect(recentMails.length).toBeGreaterThan(0);

    const inconsistentPickups = await db.execute(
      sql`select count(*)::int as count from reservations where tenant_id = ${tenantId} and picked_up_at is not null and picked_up_at < created_at`,
    );
    expect(Number((inconsistentPickups.rows[0] as { count: number }).count)).toBe(0);

    const pending = await db
      .select({ count: sql<string>`count(*)` })
      .from(customerLinkRequests)
      .where(
        and(
          eq(customerLinkRequests.tenantId, tenantId),
          eq(customerLinkRequests.status, 'PENDING'),
        ),
      );
    expect(Number(pending[0]?.count ?? 0)).toBeGreaterThanOrEqual(1);
  });
});
