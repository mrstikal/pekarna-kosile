import type { StaffReservationInput } from '@bakery/contracts';
import { availabilityForDay } from '@bakery/domain';
import { customers, reservationEvents, reservations, tenants } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { AuthService } from '../../auth/auth.service';
import type { RequestContext } from '../../auth/request-context';
import type { StockService } from '../../inventory/stock.service';
import type { AvailabilityService } from '../../planning/availability.service';
import type { ReservationCreateService } from '../../reservations/reservation-create.service';
import type { RetailCustomer } from './retail-customers';
import type { SimulationParams } from './params';
import { pick } from './prng';

type TenantRow = typeof tenants.$inferSelect;

export async function applyMorningBreadStory(input: {
  availability: AvailabilityService;
  create: ReservationCreateService;
  staffCtx: RequestContext;
  tenantId: string;
  staffUserId: string;
  tomorrow: string;
  stories: SimulationParams['stories'];
  retail: RetailCustomer[];
  slots: { id: string; startMinute: number }[];
  random: () => number;
}): Promise<void> {
  const slot = input.slots.find((item) => item.startMinute === 420) ?? input.slots[0];
  if (!slot) {
    return;
  }
  for (let guard = 0; guard < 200; guard += 1) {
    const availabilityInput = await input.availability.input(input.tenantId, input.tomorrow);
    const product = availabilityInput.ctx.products.find(
      (item) => item.code === input.stories.tomorrowMorningBreadProduct,
    );
    if (!product) {
      return;
    }
    const free = availabilityForDay(availabilityInput).free[product.id] ?? {};
    const maxFree = Math.max(0, ...Object.values(free));
    if (maxFree <= input.stories.tomorrowMorningBreadLeft) {
      return;
    }
    const quantity = Math.min(2, maxFree - input.stories.tomorrowMorningBreadLeft);
    const customer = pick(input.random, input.retail);
    const reservation: StaffReservationInput = {
      customerId: customer.customerId,
      date: input.tomorrow,
      slotId: slot.id,
      lines: [{ productId: product.id, quantity }],
    };
    try {
      await input.create.create(input.staffCtx, reservation, 'PHONE', input.staffUserId);
    } catch {
      return;
    }
  }
}

export async function applyLowStockStory(input: {
  stock: StockService;
  tenantId: string;
  staffUserId: string;
  ingredientCode: string;
  belowSafety: number;
}): Promise<void> {
  const levels = await input.stock.list(input.tenantId);
  const ingredient = levels.find((level) => level.code === input.ingredientCode);
  if (!ingredient) {
    return;
  }
  const target = ingredient.safetyStock - input.belowSafety;
  if (ingredient.stock <= target) {
    return;
  }
  await input.stock.writeOff(
    input.tenantId,
    {
      ingredientId: ingredient.ingredientId,
      quantity: ingredient.stock - target,
      note: 'Poškozené balení',
    },
    input.staffUserId,
  );
}

export async function applyNoShowStory(input: {
  db: Db;
  tenantId: string;
  email: string;
  count: number;
}): Promise<void> {
  const customerRows = await input.db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.tenantId, input.tenantId), eq(customers.email, input.email)))
    .limit(1);
  const customer = customerRows[0];
  if (!customer) {
    return;
  }
  const rows = await input.db
    .select({ id: reservations.id, status: reservations.status, date: reservations.date })
    .from(reservations)
    .where(
      and(
        eq(reservations.tenantId, input.tenantId),
        eq(reservations.customerId, customer.id),
        inArray(reservations.status, ['PICKED_UP', 'NO_SHOW']),
      ),
    )
    .orderBy(desc(reservations.date), desc(reservations.number));
  const targets = rows.slice(0, input.count);
  const others = rows.slice(input.count);
  for (const row of targets) {
    if (row.status === 'NO_SHOW') {
      continue;
    }
    await input.db
      .update(reservations)
      .set({ status: 'NO_SHOW' })
      .where(and(eq(reservations.tenantId, input.tenantId), eq(reservations.id, row.id)));
    await input.db.insert(reservationEvents).values({
      tenantId: input.tenantId,
      reservationId: row.id,
      userId: null,
      type: 'NO_SHOW',
      payload: { from: row.status, to: 'NO_SHOW', story: true },
    });
  }
  for (const row of others) {
    await input.db
      .update(reservations)
      .set({ status: 'PICKED_UP' })
      .where(and(eq(reservations.tenantId, input.tenantId), eq(reservations.id, row.id)));
    await input.db.insert(reservationEvents).values({
      tenantId: input.tenantId,
      reservationId: row.id,
      userId: null,
      type: 'PICKED_UP',
      payload: { from: row.status, to: 'PICKED_UP', story: true },
    });
  }
}

export async function applyPendingLinkStory(input: {
  auth: AuthService;
  tenant: TenantRow;
  stories: SimulationParams['stories'];
  retail: RetailCustomer[];
}): Promise<void> {
  const total = input.retail.length;
  for (let offset = 0; offset < total; offset += 1) {
    const index = (input.stories.pendingLinkRequest.phoneOfExistingCustomerIndex + offset) % total;
    const candidate = input.retail[index];
    if (candidate.userId !== null) {
      continue;
    }
    await input.auth.register(input.tenant, {
      name: input.stories.pendingLinkRequest.name,
      email: input.stories.pendingLinkRequest.email,
      phone: `+420731${String(100000 + candidate.index).padStart(6, '0')}`,
      password: 'Kosile2026!',
      consent: true,
    });
    return;
  }
}
