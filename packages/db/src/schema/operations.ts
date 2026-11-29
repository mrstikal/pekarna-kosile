import { sql } from 'drizzle-orm';
import { boolean, check, date, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { tenants } from './platform';

export const resources = pgTable(
  'resources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    kind: text('kind').notNull(),
    capacityUnits: integer('capacity_units').notNull().default(0),
    cycleMinutes: integer('cycle_minutes').notNull().default(0),
    efficiencyPermille: integer('efficiency_permille').notNull().default(700),
    note: text('note').notNull().default(''),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [
    unique('resources_tenant_code_uq').on(t.tenantId, t.code),
    check('resources_kind_ck', sql`${t.kind} in ('MIXER', 'OVEN', 'FRYER', 'LABOR', 'OTHER')`),
  ],
);

export const bakePrograms = pgTable(
  'bake_programs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    resourceId: uuid('resource_id')
      .notNull()
      .references(() => resources.id),
    cycleMinutes: integer('cycle_minutes').notNull(),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [unique('bake_programs_tenant_code_uq').on(t.tenantId, t.code)],
);

export const waves = pgTable(
  'waves',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    startMinute: integer('start_minute').notNull(),
    ovenStartMinute: integer('oven_start_minute').notNull(),
    readyMinute: integer('ready_minute').notNull(),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [unique('waves_tenant_code_uq').on(t.tenantId, t.code)],
);

export const pickupSlots = pgTable('pickup_slots', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  startMinute: integer('start_minute').notNull(),
  endMinute: integer('end_minute').notNull(),
  sortOrder: integer('sort_order').notNull(),
});

export const shifts = pgTable('shifts', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  weekday: integer('weekday').notNull(),
  startMinute: integer('start_minute').notNull(),
  endMinute: integer('end_minute').notNull(),
  bakers: integer('bakers').notNull(),
});

export const calendarExceptions = pgTable(
  'calendar_exceptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    isOpen: boolean('is_open').notNull(),
    note: text('note').notNull().default(''),
  },
  (t) => [unique('calendar_exceptions_tenant_date_uq').on(t.tenantId, t.date)],
);
