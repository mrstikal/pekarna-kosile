import { customers, tenants, users } from '@bakery/db';
import type { Db } from '@bakery/db';
import { normalizeSearch } from '@bakery/domain';
import { and, eq } from 'drizzle-orm';
import type { AuthService } from '../../auth/auth.service';
import type { CustomersService } from '../../customers/customers.service';
import { readJson } from '../seed-files';
import { pick } from './prng';
import type { SimulationParams } from './params';

type TenantRow = typeof tenants.$inferSelect;
type UserRow = typeof users.$inferSelect;

interface NamesFile {
  maleFirst: string[];
  femaleFirst: string[];
  surnames: string[][];
}

export interface RetailCustomer {
  index: number;
  customerId: string;
  userId: string | null;
  email: string | null;
  name: string;
}

function ascii(value: string): string {
  return normalizeSearch(value).replace(/\s+/g, '');
}

export async function createRetailCustomers(
  db: Db,
  auth: AuthService,
  customersService: CustomersService,
  tenant: TenantRow,
  staffUserId: string,
  params: SimulationParams,
  random: () => number,
): Promise<RetailCustomer[]> {
  const names = readJson<NamesFile>('names.json');
  const planned: { name: string; phone: string; email: string | null }[] = [];
  for (let index = 0; index < params.retailCustomers; index += 1) {
    const male = index % 2 === 0;
    const first = pick(random, male ? names.maleFirst : names.femaleFirst);
    const surname = pick(random, names.surnames)[male ? 0 : 1];
    const name = `${first} ${surname}`;
    const phone = `+420731${String(100000 + index).padStart(6, '0')}`;
    const online = random() < params.onlineAccountShare;
    planned.push({
      name,
      phone,
      email: online ? `${ascii(first)}.${ascii(surname)}.${index}@posta.example` : null,
    });
  }

  const created: RetailCustomer[] = [];
  for (let index = 0; index < planned.length; index += 1) {
    const entry = planned[index];
    if (entry.email) {
      const result = await auth.register(tenant, {
        name: entry.name,
        email: entry.email,
        phone: entry.phone,
        password: 'Kosile2026!',
        consent: true,
      });
      const customerId = result.me.customer?.id;
      if (!customerId) {
        throw new Error(`Registrace zákazníka ${entry.email} nevytvořila zákazníka.`);
      }
      created.push({ index, customerId, userId: null, email: entry.email, name: entry.name });
    } else {
      const customer = await customersService.create(
        tenant.id,
        { name: entry.name, phone: entry.phone, kind: 'PERSON' },
        staffUserId,
        { today: new Date().toISOString().slice(0, 10), noShowWindowDays: 90, noShowBlockThreshold: 3 },
      );
      created.push({ index, customerId: customer.id, userId: null, email: null, name: entry.name });
    }
  }

  const userRows = await db
    .select({ id: users.id, customerId: users.customerId })
    .from(users)
    .where(and(eq(users.tenantId, tenant.id), eq(users.role, 'CUSTOMER')));
  const userByCustomer = new Map(
    userRows.filter((row) => row.customerId !== null).map((row) => [row.customerId as string, row.id]),
  );
  return created.map((customer) => ({
    ...customer,
    userId: userByCustomer.get(customer.customerId) ?? null,
  }));
}

export async function loadCustomerByEmail(
  db: Db,
  tenantId: string,
  email: string,
): Promise<{ customerId: string; userId: string | null } | null> {
  const rows = await db
    .select({ customerId: customers.id, userId: users.id })
    .from(customers)
    .leftJoin(users, eq(users.customerId, customers.id))
    .where(and(eq(customers.tenantId, tenantId), eq(customers.email, email)))
    .limit(1);
  return rows[0] ? { customerId: rows[0].customerId, userId: rows[0].userId } : null;
}

export function findUserRow(usersList: UserRow[], id: string | null): UserRow | null {
  return usersList.find((user) => user.id === id) ?? null;
}
