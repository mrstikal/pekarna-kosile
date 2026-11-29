import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { products } from './catalog';
import { pickupSlots, waves } from './operations';
import { customers, tenants } from './platform';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const reservations = pgTable(
  'reservations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    number: bigserial('number', { mode: 'number' }).notNull().unique(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id),
    date: date('date', { mode: 'string' }).notNull(),
    slotId: uuid('slot_id')
      .notNull()
      .references(() => pickupSlots.id),
    channel: text('channel').notNull(),
    status: text('status').notNull().default('CONFIRMED'),
    standingOrderId: uuid('standing_order_id').references(() => standingOrders.id),
    note: text('note').notNull().default(''),
    totalHalers: integer('total_halers').notNull(),
    createdByUserId: uuid('created_by_user_id'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    pickedUpAt: ts('picked_up_at'),
    cancelledAt: ts('cancelled_at'),
  },
  (t) => [
    index('reservations_tenant_date_idx').on(t.tenantId, t.date),
    uniqueIndex('reservations_standing_date_uq')
      .on(t.standingOrderId, t.date)
      .where(sql`standing_order_id is not null`),
    check('reservations_channel_ck', sql`${t.channel} in ('PHONE', 'ONLINE', 'STANDING')`),
    check(
      'reservations_status_ck',
      sql`${t.status} in ('CONFIRMED', 'READY', 'PICKED_UP', 'NO_SHOW', 'CANCELLED')`,
    ),
  ],
);

export const reservationLines = pgTable(
  'reservation_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    reservationId: uuid('reservation_id')
      .notNull()
      .references(() => reservations.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    waveId: uuid('wave_id')
      .notNull()
      .references(() => waves.id),
    quantity: integer('quantity').notNull(),
    unitPriceHalers: integer('unit_price_halers').notNull(),
  },
  (t) => [index('reservation_lines_reservation_idx').on(t.reservationId)],
);

export const reservationEvents = pgTable('reservation_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  reservationId: uuid('reservation_id')
    .notNull()
    .references(() => reservations.id, { onDelete: 'cascade' }),
  at: ts('at').notNull().defaultNow(),
  userId: uuid('user_id'),
  type: text('type').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
});

export const standingOrders = pgTable('standing_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  customerId: uuid('customer_id')
    .notNull()
    .references(() => customers.id),
  slotId: uuid('slot_id')
    .notNull()
    .references(() => pickupSlots.id),
  weekdays: integer('weekdays').array().notNull(),
  validFrom: date('valid_from', { mode: 'string' }).notNull(),
  validTo: date('valid_to', { mode: 'string' }),
  isActive: boolean('is_active').notNull().default(true),
  note: text('note').notNull().default(''),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const standingOrderLines = pgTable('standing_order_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  standingOrderId: uuid('standing_order_id')
    .notNull()
    .references(() => standingOrders.id, { onDelete: 'cascade' }),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id),
  quantity: integer('quantity').notNull(),
});

export const standingOrderConflicts = pgTable(
  'standing_order_conflicts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    standingOrderId: uuid('standing_order_id')
      .notNull()
      .references(() => standingOrders.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    reason: text('reason').notNull(),
    message: text('message').notNull(),
    resolved: boolean('resolved').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('standing_order_conflicts_uq').on(t.standingOrderId, t.date),
    check('standing_order_conflicts_reason_ck', sql`${t.reason} in ('PARTIAL', 'FAILED')`),
  ],
);
