import { randomUUID } from 'node:crypto';
import {
  bakePrograms,
  customers,
  pickupSlots,
  resources,
  shifts,
  tenants,
  tenantSettings,
  users,
  waves,
} from '@bakery/db';
import type { Db } from '@bakery/db';
import { toBusinessMoment } from '@bakery/domain';
import { hashPassword } from '../../src/auth/password';
import { importMasterData } from '../../src/seed/import-master-data';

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
        startMinute: 255,
        ovenStartMinute: 405,
        readyMinute: 525,
        sortOrder: 2,
      },
      {
        tenantId: tenant.id,
        code: 'POLEDNI',
        name: 'Polední',
        startMinute: 405,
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

const RESOURCE_SPECS = [
  { code: 'MIX_SPIRAL', name: 'Spirálový hnětač', kind: 'MIXER', capacityUnits: 45000, cycleMinutes: 20, efficiencyPermille: 700, sortOrder: 1 },
  { code: 'MIX_PLANET', name: 'Planetární šlehač', kind: 'MIXER', capacityUnits: 10000, cycleMinutes: 15, efficiencyPermille: 700, sortOrder: 2 },
  { code: 'OVEN_DECK', name: 'Etážová pec', kind: 'OVEN', capacityUnits: 80, cycleMinutes: 0, efficiencyPermille: 700, sortOrder: 3 },
  { code: 'OVEN_ROT', name: 'Rotační pec', kind: 'OVEN', capacityUnits: 16, cycleMinutes: 0, efficiencyPermille: 700, sortOrder: 4 },
  { code: 'FRYER', name: 'Pekařská fritéza', kind: 'FRYER', capacityUnits: 22, cycleMinutes: 0, efficiencyPermille: 700, sortOrder: 5 },
  { code: 'LABOR', name: 'Pekaři', kind: 'LABOR', capacityUnits: 0, cycleMinutes: 0, efficiencyPermille: 850, sortOrder: 6 },
  { code: 'DIVIDER', name: 'Dělička a tvarovačka', kind: 'OTHER', capacityUnits: 0, cycleMinutes: 0, efficiencyPermille: 700, sortOrder: 7 },
  { code: 'PROOFER', name: 'Kynárna', kind: 'OTHER', capacityUnits: 0, cycleMinutes: 0, efficiencyPermille: 700, sortOrder: 8 },
  { code: 'SHEETER', name: 'Laminovačka', kind: 'OTHER', capacityUnits: 0, cycleMinutes: 0, efficiencyPermille: 700, sortOrder: 9 },
  { code: 'RETARDER', name: 'Retardér', kind: 'OTHER', capacityUnits: 0, cycleMinutes: 0, efficiencyPermille: 700, sortOrder: 10 },
  { code: 'FRIDGE', name: 'Chladnička a mrazák', kind: 'OTHER', capacityUnits: 0, cycleMinutes: 0, efficiencyPermille: 700, sortOrder: 11 },
];

const PROGRAM_SPECS = [
  { code: 'P_ROT_BILE', name: 'Bílé pečivo', resourceCode: 'OVEN_ROT', cycleMinutes: 25, sortOrder: 1 },
  { code: 'P_ROT_SLADKE', name: 'Sladké pečivo', resourceCode: 'OVEN_ROT', cycleMinutes: 22, sortOrder: 2 },
  { code: 'P_ROT_VANOCKA', name: 'Vánočky a mazance', resourceCode: 'OVEN_ROT', cycleMinutes: 40, sortOrder: 3 },
  { code: 'P_ROT_BABOVKA', name: 'Bábovky', resourceCode: 'OVEN_ROT', cycleMinutes: 50, sortOrder: 4 },
  { code: 'P_DECK_CHLEB', name: 'Chléb', resourceCode: 'OVEN_DECK', cycleMinutes: 55, sortOrder: 5 },
  { code: 'P_DECK_BAGETA', name: 'Bagety', resourceCode: 'OVEN_DECK', cycleMinutes: 25, sortOrder: 6 },
  { code: 'P_FRY_KOBLIHY', name: 'Koblihy', resourceCode: 'FRYER', cycleMinutes: 6, sortOrder: 7 },
];

const SHIFT_SPECS = [
  { weekday: 1, startMinute: 210, endMinute: 660, bakers: 2 },
  { weekday: 2, startMinute: 210, endMinute: 660, bakers: 2 },
  { weekday: 3, startMinute: 210, endMinute: 660, bakers: 2 },
  { weekday: 4, startMinute: 210, endMinute: 660, bakers: 2 },
  { weekday: 5, startMinute: 210, endMinute: 660, bakers: 2 },
  { weekday: 6, startMinute: 210, endMinute: 660, bakers: 2 },
  { weekday: 1, startMinute: 660, endMinute: 900, bakers: 1 },
  { weekday: 2, startMinute: 660, endMinute: 900, bakers: 1 },
  { weekday: 3, startMinute: 660, endMinute: 900, bakers: 1 },
  { weekday: 4, startMinute: 660, endMinute: 900, bakers: 1 },
  { weekday: 5, startMinute: 660, endMinute: 900, bakers: 1 },
];

export async function insertOperationsFixture(db: Db, tenantId: string): Promise<Record<string, string>> {
  const resourceRows = await db
    .insert(resources)
    .values(RESOURCE_SPECS.map((spec) => ({ tenantId, note: '', ...spec })))
    .returning();
  const byCode = new Map(resourceRows.map((row) => [row.code, row.id]));

  const programRows = await db
    .insert(bakePrograms)
    .values(
      PROGRAM_SPECS.map((spec) => ({
        tenantId,
        code: spec.code,
        name: spec.name,
        resourceId: byCode.get(spec.resourceCode)!,
        cycleMinutes: spec.cycleMinutes,
        sortOrder: spec.sortOrder,
      })),
    )
    .returning();
  for (const row of programRows) {
    byCode.set(row.code, row.id);
  }

  await db.insert(shifts).values(SHIFT_SPECS.map((spec) => ({ tenantId, ...spec })));

  return Object.fromEntries(byCode);
}

export async function createSeededTenant(
  db: Db,
  opts?: { now?: Date },
): Promise<{ tenantId: string; slug: string }> {
  const now = opts?.now ?? new Date('2026-12-01T09:30:00+01:00');
  const today = toBusinessMoment(now).date;
  const slug = `t-${randomUUID().slice(0, 8)}`;
  const result = await importMasterData(db, { slug, today, now, stockAt: now });
  return { tenantId: result.tenantId, slug };
}
