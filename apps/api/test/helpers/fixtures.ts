import { randomUUID } from 'node:crypto';
import { customers, pickupSlots, tenants, tenantSettings, users, waves } from '@bakery/db';
import type { Db } from '@bakery/db';
import { hashPassword } from '../../src/auth/password';

export interface BareUserSpec {
  email: string;
  role: 'OWNER' | 'STAFF' | 'BAKER' | 'CUSTOMER';
  displayName?: string;
  password?: string;
  linkCustomer?: boolean;
  isActive?: boolean;
}

export interface BareTenantResult {
  tenant: typeof tenants.$inferSelect;
  slug: string;
  slots: (typeof pickupSlots.$inferSelect)[];
  waves: (typeof waves.$inferSelect)[];
  users: (typeof users.$inferSelect)[];
}

export async function createBareTenant(
  db: Db,
  opts?: { slug?: string; users?: BareUserSpec[] },
): Promise<BareTenantResult> {
  const slug = opts?.slug ?? `t-${randomUUID().slice(0, 8)}`;
  const [tenant] = await db.insert(tenants).values({ slug, name: 'Testovací pekárna' }).returning();
  await db.insert(tenantSettings).values({ tenantId: tenant.id });

  const slotRows = await db
    .insert(pickupSlots)
    .values([
      { tenantId: tenant.id, startMinute: 420, endMinute: 540, sortOrder: 1 },
      { tenantId: tenant.id, startMinute: 540, endMinute: 660, sortOrder: 2 },
      { tenantId: tenant.id, startMinute: 660, endMinute: 780, sortOrder: 3 },
      { tenantId: tenant.id, startMinute: 780, endMinute: 900, sortOrder: 4 },
    ])
    .returning();

  const waveRows = await db
    .insert(waves)
    .values([
      {
        tenantId: tenant.id,
        code: 'RANNI',
        name: 'Ranní',
        startMinute: 210,
        ovenStartMinute: 255,
        readyMinute: 405,
        sortOrder: 1,
      },
      {
        tenantId: tenant.id,
        code: 'DOPOLEDNI',
        name: 'Dopolední',
        startMinute: 405,
        ovenStartMinute: 405,
        readyMinute: 525,
        sortOrder: 2,
      },
      {
        tenantId: tenant.id,
        code: 'POLEDNI',
        name: 'Polední',
        startMinute: 525,
        ovenStartMinute: 555,
        readyMinute: 750,
        sortOrder: 3,
      },
    ])
    .returning();

  const userRows: (typeof users.$inferSelect)[] = [];
  let counter = 0;
  for (const spec of opts?.users ?? []) {
    counter += 1;
    let customerId: string | null = null;
    if (spec.linkCustomer) {
      const phone = `+420777000${String(counter).padStart(3, '0')}`;
      const [customer] = await db
        .insert(customers)
        .values({
          tenantId: tenant.id,
          name: spec.displayName ?? spec.email,
          phone,
          email: null,
          kind: 'PERSON',
          note: '',
          searchText: 'zakaznik',
        })
        .returning();
      customerId = customer.id;
    }
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: spec.email.toLowerCase(),
        passwordHash: await hashPassword(spec.password ?? 'Test1234!'),
        role: spec.role,
        displayName: spec.displayName ?? spec.email,
        customerId,
        isActive: spec.isActive ?? true,
      })
      .returning();
    userRows.push(user);
  }

  return { tenant, slug, slots: slotRows, waves: waveRows, users: userRows };
}
