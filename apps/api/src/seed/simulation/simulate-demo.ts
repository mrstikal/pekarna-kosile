import type { INestApplicationContext } from '@nestjs/common';
import type { ClosureInput, StaffReservationInput } from '@bakery/contracts';
import { addDays, isProducedOn, toInstant } from '@bakery/domain';
import {
  customers,
  demoResets,
  orderCycles,
  planItems,
  productDefaults,
  purchaseOrders,
  reservationLines,
  reservations,
  tenantSettings,
  tenants,
  truncateAll,
  users,
} from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import { AuthService } from '../../auth/auth.service';
import type { RequestContext } from '../../auth/request-context';
import { PricingService } from '../../costing/pricing.service';
import { ClockService } from '../../common/clock.service';
import { AppError } from '../../common/errors';
import { CustomersService } from '../../customers/customers.service';
import { DB } from '../../db/db.tokens';
import { ConsumptionService } from '../../inventory/consumption.service';
import { PurchaseOrdersService } from '../../inventory/purchase-orders.service';
import { StockService } from '../../inventory/stock.service';
import { MailService } from '../../mail/mail.service';
import { AvailabilityService } from '../../planning/availability.service';
import { ClosuresService } from '../../planning/closures.service';
import { CyclesService } from '../../planning/cycles.service';
import { PlanContextService } from '../../planning/plan-context.service';
import { ReservationCreateService } from '../../reservations/reservation-create.service';
import { ReservationQueryService } from '../../reservations/reservation-query.service';
import { ReservationStatusService } from '../../reservations/reservation-status.service';
import { MaterializerService } from '../../standing-orders/materializer.service';
import { importMasterData } from '../import-master-data';
import { buildEvents, walkinFor } from './events';
import type { DemoEvent } from './events';
import { fingerprint } from './fingerprint';
import type { DemoFingerprint } from './fingerprint';
import { loadSimulationParams } from './params';
import { evaluateChecks, runPlausibilityChecks } from './plausibility';
import type { CheckMode } from './plausibility';
import type { PlausibilityResult } from './plausibility';
import { mulberry32 } from './prng';
import { createRetailCustomers } from './retail-customers';
import type { RetailCustomer } from './retail-customers';
import {
  applyLowStockStory,
  applyMorningBreadStory,
  applyNoShowStory,
  applyPendingLinkStory,
} from './stories';

export interface SimulationResult {
  fingerprint: DemoFingerprint;
  checks: PlausibilityResult[];
}

type TenantRow = typeof tenants.$inferSelect;
type UserRow = typeof users.$inferSelect;

export async function simulateDemo(
  app: Pick<INestApplicationContext, 'get'>,
  now: Date,
  opts: { historyDays?: number; futureDays?: number; checks?: boolean | CheckMode } = {},
): Promise<SimulationResult> {
  const db = app.get<Db>(DB);
  const clock = app.get(ClockService);
  const mail = app.get(MailService);
  const planContext = app.get(PlanContextService);
  const authService = app.get(AuthService);
  const customersService = app.get(CustomersService);
  const createService = app.get(ReservationCreateService);
  const queryService = app.get(ReservationQueryService);
  const statusService = app.get(ReservationStatusService);
  const materializer = app.get(MaterializerService);
  const purchases = app.get(PurchaseOrdersService);
  const closures = app.get(ClosuresService);
  const consumption = app.get(ConsumptionService);
  const stock = app.get(StockService);
  const availability = app.get(AvailabilityService);
  const cycles = app.get(CyclesService);
  const pricing = app.get(PricingService);

  const params = loadSimulationParams();
  const historyDays = opts.historyDays ?? params.historyDays;
  const futureDays = opts.futureDays ?? params.futureDays;
  const effective = { ...params, historyDays, futureDays };

  let attemptId: string | null = null;
  const runSimulation = async (): Promise<SimulationResult> => {
  const today = clock.business().date;
  const start = addDays(today, -historyDays);

  const previousAttempts = await db.select().from(demoResets);
  await truncateAll(db);
  const cutoff = now.getTime() - 30 * 86400000;
  const history = previousAttempts.filter((row) => row.startedAt.getTime() >= cutoff);
  if (history.length > 0) {
    await db.insert(demoResets).values(
      history.map((row) => ({
        id: row.id,
        startedAt: row.startedAt,
        finishedAt: row.finishedAt,
        error: row.error,
      })),
    );
  }
  const attemptRows = await db
    .insert(demoResets)
    .values({ startedAt: now })
    .returning({ id: demoResets.id });
  attemptId = attemptRows[0].id;
  await importMasterData(db, {
    slug: 'kosile',
    today,
    now,
    stockAt: toInstant(addDays(start, -1), 600),
  });

  const tenantRows = await db.select().from(tenants).where(eq(tenants.slug, 'kosile')).limit(1);
  const tenant = tenantRows[0];
  if (!tenant) {
    throw new Error('Demo tenant nebyl vytvořen.');
  }
  const settingsRows = await db
    .select()
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenant.id))
    .limit(1);
  const settingsRow = settingsRows[0];
  const userRows = await db.select().from(users).where(eq(users.tenantId, tenant.id));
  const staffUser = userRows.find((row) => row.role === 'STAFF');
  const ownerUser = userRows.find((row) => row.role === 'OWNER');
  const bakerUser = userRows.find((row) => row.role === 'BAKER');
  if (!settingsRow || !staffUser || !ownerUser || !bakerUser) {
    throw new Error('Demo uživatelé nebyli vytvořeni.');
  }

  const cycleRows = [];
  for (let offset = 8; offset >= 1; offset -= 1) {
    cycleRows.push({
      tenantId: tenant.id,
      deliveryDate: addDays(start, -offset),
      closedAt: toInstant(addDays(start, -1), 600),
    });
  }
  await db.insert(orderCycles).values(cycleRows);

  const random = mulberry32(effective.randomSeed);
  const retail = await createRetailCustomers(
    db,
    authService,
    customersService,
    tenant,
    staffUser.id,
    effective,
    random,
  );
  const customerUsers = await db
    .select()
    .from(users)
    .where(and(eq(users.tenantId, tenant.id), eq(users.role, 'CUSTOMER')));
  const userByCustomer = new Map(
    customerUsers.filter((row) => row.customerId).map((row) => [row.customerId as string, row]),
  );
  const demoCustomers = await db
    .select({
      customerId: customers.id,
      name: customers.name,
      email: customers.email,
      userId: users.id,
    })
    .from(customers)
    .leftJoin(users, eq(users.customerId, customers.id))
    .where(
      and(
        eq(customers.tenantId, tenant.id),
        inArray(customers.email, ['zakaznik@kosile.example', 'zakaznik2@kosile.example']),
      ),
    );
  const allRetail = [
    ...retail,
    ...demoCustomers.map((row, index) => ({
      index: retail.length + index,
      customerId: row.customerId,
      userId: row.userId,
      email: row.email,
      name: row.name,
    })),
  ];

  const bundle = await planContext.load(tenant.id);
  const defaultsRows = await db
    .select()
    .from(productDefaults)
    .where(eq(productDefaults.tenantId, tenant.id));
  const defaults = new Map<string, Map<number, number>>();
  for (const row of defaultsRows) {
    const byWeekday = defaults.get(row.productId) ?? new Map<number, number>();
    byWeekday.set(row.weekday, (byWeekday.get(row.weekday) ?? 0) + row.quantity);
    defaults.set(row.productId, byWeekday);
  }

  const { events, walkinDemand } = buildEvents({
    params: effective,
    random,
    data: { ctx: bundle.ctx, slots: bundle.slots, defaults },
    retail: allRetail,
    start,
    today,
    now,
  });

  const baseCtx = (user: UserRow | null): RequestContext => ({
    tenant: tenant as TenantRow,
    settings: settingsRow,
    user,
  });
  const staffCtx = baseCtx(staffUser);
  const ownerCtx = baseCtx(ownerUser);

  const createdBySeq = new Map<number, { id: string; channel: 'ONLINE' | 'PHONE'; customer: RetailCustomer }>();
  const walkinMap = walkinDemand;

  const plannedByDateProduct = async (date: string) => {
    const rows = await db
      .select()
      .from(planItems)
      .where(and(eq(planItems.tenantId, tenant.id), eq(planItems.date, date)));
    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(row.productId, (map.get(row.productId) ?? 0) + row.plannedQty);
    }
    return map;
  };

  const createReservation = async (event: Extract<DemoEvent, { kind: 'reservation' }>) => {
    let lines = [...event.payload.lines];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      clock.setOverride(event.at);
      const user =
        event.payload.channel === 'ONLINE'
          ? userByCustomer.get(event.payload.customer.customerId) ?? null
          : staffUser;
      const input: StaffReservationInput = {
        customerId: event.payload.customer.customerId,
        date: event.payload.date,
        slotId: event.payload.slotId,
        lines,
      };
      try {
        const result = await createService.create(
          baseCtx(user),
          input,
          event.payload.channel,
          event.payload.channel === 'PHONE' ? staffUser.id : null,
        );
        createdBySeq.set(event.payload.seq, {
          id: result.id,
          channel: event.payload.channel,
          customer: allRetail.find(
            (entry) => entry.customerId === event.payload.customer.customerId,
          )!,
        });
        return;
      } catch (error) {
        if (error instanceof AppError && error.code === 'RULE_VIOLATION') {
          const violations = (error.appDetails ?? []) as { productId?: string }[];
          const failed = violations
            .map((violation) => violation.productId)
            .filter((id): id is string => Boolean(id));
          lines = lines.filter((line) => !failed.includes(line.productId));
          if (lines.length === 0) {
            return;
          }
          continue;
        }
        if (error instanceof AppError && error.code === 'NOT_AVAILABLE') {
          const details = (error.appDetails ?? {}) as { items?: { productId?: string }[] };
          const ids = (details.items ?? [])
            .map((item) => item.productId)
            .filter((id): id is string => Boolean(id));
          lines = lines.filter((line) => !ids.includes(line.productId));
          if (lines.length === 0) {
            return;
          }
          continue;
        }
        return;
      }
    }
  };

  const cancelReservation = async (event: Extract<DemoEvent, { kind: 'cancel' }>) => {
    const created = createdBySeq.get(event.payload.seq);
    if (!created) {
      return;
    }
    clock.setOverride(event.at);
    const user =
      created.channel === 'ONLINE'
        ? userByCustomer.get(event.payload.customer.customerId) ?? null
        : null;
    try {
      if (user) {
        await statusService.cancelByCustomer(baseCtx(user), created.id);
        return;
      }
    } catch {
      // fall back to a staff cancellation
    }
    try {
      await statusService.changeStatus(staffCtx, created.id, { status: 'CANCELLED' });
    } catch {
      // ignore transitions that are no longer possible
    }
  };

  const runClosure = async (date: string) => {
    clock.setOverride(toInstant(date, 900));
    const list = await queryService.list(tenant.id, { date });
    for (const reservation of [...list].sort((a, b) => a.number - b.number)) {
      if (reservation.status === 'CANCELLED' || reservation.status === 'NO_SHOW') {
        continue;
      }
      const decision = mulberry32(effective.randomSeed ^ reservation.number)();
      const retailChannel = reservation.channel === 'ONLINE' || reservation.channel === 'PHONE';
      if (retailChannel && decision < effective.noShowShare) {
        continue;
      }
      const slotLength = reservation.slot.endMinute - reservation.slot.startMinute;
      const minute =
        reservation.slot.startMinute + 5 + Math.floor(decision * Math.max(1, slotLength - 10));
      clock.setOverride(toInstant(date, minute));
      try {
        await statusService.changeStatus(staffCtx, reservation.id, { status: 'PICKED_UP' });
      } catch {
        // leave the reservation in its current state
      }
    }

    clock.setOverride(toInstant(date, 900));
    await statusService.markNoShows(tenant.id);

    const planned = await plannedByDateProduct(date);
    const pickedRows = await db
      .select({ productId: reservationLines.productId, quantity: reservationLines.quantity })
      .from(reservationLines)
      .innerJoin(reservations, eq(reservations.id, reservationLines.reservationId))
      .where(
        and(
          eq(reservations.tenantId, tenant.id),
          eq(reservations.date, date),
          eq(reservations.status, 'PICKED_UP'),
        ),
      );
    const pickedUp = new Map<string, number>();
    for (const row of pickedRows) {
      pickedUp.set(row.productId, (pickedUp.get(row.productId) ?? 0) + row.quantity);
    }

    const lines: ClosureInput['lines'] = [];
    for (const product of bundle.ctx.products) {
      const plannedQty = planned.get(product.id) ?? 0;
      if (plannedQty <= 0 || !isProducedOn(product, date, bundle.ctx).produced) {
        continue;
      }
      const demand = walkinFor(walkinMap, date, product.id);
      const counter = Math.max(0, plannedQty - (pickedUp.get(product.id) ?? 0));
      const sold = Math.min(demand, counter);
      const leftoverQty = counter - sold;
      const soldOutMinute =
        demand > counter
          ? Math.min(899, counter === 0 ? 420 : 420 + Math.floor((480 * counter) / demand))
          : null;
      lines.push({ productId: product.id, leftoverQty, soldOutMinute });
    }
    if (lines.length > 0) {
      await closures.save(staffCtx, date, { lines });
    }
    await consumption.postConsumption(tenant.id, date);
  };

  const findOrder = async (date: string, status: string) => {
    const rows = await db
      .select()
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.tenantId, tenant.id),
          eq(purchaseOrders.deliveryDate, date),
          eq(purchaseOrders.status, status),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  };

  const mailCutoff = now.getTime() - 48 * 60 * 60 * 1000;
  for (const event of events) {
    if (event.at.getTime() > now.getTime()) {
      break;
    }
    clock.setOverride(event.at);
    mail.suppressed = event.at.getTime() < mailCutoff;
    try {
      switch (event.kind) {
        case 'materialize':
          await materializer.materializeAll(tenant.id);
          break;
        case 'receive': {
          const order = await findOrder(event.date, 'SENT');
          if (order) {
            await purchases.receive(tenant.id, order.id, {}, bakerUser.id);
          }
          break;
        }
        case 'closure':
          await runClosure(event.date);
          break;
        case 'cycles':
          await cycles.ensureDueCyclesClosed(tenant.id);
          break;
        case 'send': {
          const order = await findOrder(addDays(event.date, 1), 'DRAFT');
          if (order) {
            await purchases.send(tenant.id, order.id, ownerUser.id);
          }
          break;
        }
        case 'reservation':
          await createReservation(event);
          break;
        case 'cancel':
          await cancelReservation(event);
          break;
      }
    } catch {
      // a single failed event must not abort the history
    }
  }

  clock.setOverride(now);
  mail.suppressed = false;

  const tomorrow = addDays(today, 1);
  await applyMorningBreadStory({
    availability,
    create: createService,
    staffCtx,
    tenantId: tenant.id,
    staffUserId: staffUser.id,
    tomorrow,
    stories: effective.stories,
    retail: allRetail,
    slots: bundle.slots.map((slot) => ({ id: slot.id, startMinute: slot.startMinute })),
    random,
  });
  await applyLowStockStory({
    stock,
    tenantId: tenant.id,
    staffUserId: staffUser.id,
    ingredientCode: effective.stories.lowStockIngredient,
    belowSafety: effective.stories.lowStockBelowSafety,
  });
  await applyNoShowStory({
    db,
    tenantId: tenant.id,
    email: effective.stories.noShowCustomerEmail,
    count: effective.stories.noShowCount,
  });
  await applyPendingLinkStory({
    auth: authService,
    tenant,
    stories: effective.stories,
    retail,
  });

  let checks: PlausibilityResult[] = [];
  if (opts.checks !== false) {
    const pricingResult = await pricing.pricing(ownerCtx);
    checks = await runPlausibilityChecks({
      db,
      tenantId: tenant.id,
      today,
      ctx: bundle.ctx,
      pricing: pricingResult,
    });
    const mode: CheckMode = opts.checks === 'lenient' ? 'lenient' : 'strict';
    const { fatal, warnings } = evaluateChecks(checks, mode);
    console.log('Kontroly proveditelnosti:');
    for (const check of checks) {
      const status = check.ok ? 'PASS' : warnings.includes(check) ? 'WARN' : 'FAIL';
      console.log(`${check.check} ${status}${check.detail ? ` – ${check.detail}` : ''}`);
    }
    if (fatal.length > 0) {
      throw new Error('Kontroly proveditelnosti selhaly.');
    }
  }

  const result = await fingerprint(db, tenant.id);
  if (attemptId) {
    await db.update(demoResets).set({ finishedAt: now }).where(eq(demoResets.id, attemptId));
  }
  return { fingerprint: result, checks };
  };

  clock.setOverride(now);
  mail.suppressed = false;
  try {
    return await runSimulation();
  } catch (error) {
    if (attemptId) {
      await db
        .update(demoResets)
        .set({ error: error instanceof Error ? error.message : String(error) })
        .where(eq(demoResets.id, attemptId))
        .catch(() => undefined);
    }
    throw error;
  } finally {
    clock.setOverride(null);
    mail.suppressed = false;
  }
}
