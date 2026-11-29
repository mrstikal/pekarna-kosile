import { sql } from 'drizzle-orm';
import { boolean, check, date, integer, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { products } from './catalog';
import { waves } from './operations';
import { tenants } from './platform';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const orderCycles = pgTable(
  'order_cycles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    deliveryDate: date('delivery_date', { mode: 'string' }).notNull(),
    closedAt: ts('closed_at').notNull(),
    closedByUserId: uuid('closed_by_user_id'),
  },
  (t) => [unique('order_cycles_tenant_date_uq').on(t.tenantId, t.deliveryDate)],
);

export const planItems = pgTable(
  'plan_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    waveId: uuid('wave_id')
      .notNull()
      .references(() => waves.id),
    reservedQty: integer('reserved_qty').notNull(),
    walkinQty: integer('walkin_qty').notNull(),
    safetyQty: integer('safety_qty').notNull(),
    fillupQty: integer('fillup_qty').notNull(),
    plannedQty: integer('planned_qty').notNull(),
    cycleDeliveryDate: date('cycle_delivery_date', { mode: 'string' }).notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [unique('plan_items_tenant_date_product_wave_uq').on(t.tenantId, t.date, t.productId, t.waveId)],
);

export const productionDays = pgTable(
  'production_days',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    walkinReleased: boolean('walkin_released').notNull().default(false),
    closureSubmittedAt: ts('closure_submitted_at'),
    closureSubmittedBy: uuid('closure_submitted_by'),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.date] })],
);

export const walkinOverrides = pgTable(
  'walkin_overrides',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    waveId: uuid('wave_id')
      .notNull()
      .references(() => waves.id),
    quantity: integer('quantity').notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.date, t.productId, t.waveId] })],
);

export const planTaskChecks = pgTable(
  'plan_task_checks',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    taskKey: text('task_key').notNull(),
    checkedAt: ts('checked_at').notNull().defaultNow(),
    userId: uuid('user_id'),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.date, t.taskKey] })],
);

export const dayClosureLines = pgTable(
  'day_closure_lines',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    leftoverQty: integer('leftover_qty').notNull(),
    soldOutMinute: integer('sold_out_minute'),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.date, t.productId] })],
);
