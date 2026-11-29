import { sql } from 'drizzle-orm';
import { boolean, check, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const tenantSettings = pgTable('tenant_settings', {
  tenantId: uuid('tenant_id')
    .primaryKey()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  timezone: text('timezone').notNull().default('Europe/Prague'),
  openWeekdays: integer('open_weekdays').array().notNull().default(sql`'{1,2,3,4,5,6}'`),
  openingMinute: integer('opening_minute').notNull().default(420),
  closingMinute: integer('closing_minute').notNull().default(900),
  planCutoffMinute: integer('plan_cutoff_minute').notNull().default(960),
  orderReminderMinute: integer('order_reminder_minute').notNull().default(1020),
  orderDeadlineMinute: integer('order_deadline_minute').notNull().default(1080),
  prepWindowStartMinute: integer('prep_window_start_minute').notNull().default(750),
  prepWindowEndMinute: integer('prep_window_end_minute').notNull().default(900),
  sameDayLeadMinutes: integer('same_day_lead_minutes').notNull().default(60),
  noShowGraceMinutes: integer('no_show_grace_minutes').notNull().default(30),
  noShowBlockThreshold: integer('no_show_block_threshold').notNull().default(3),
  noShowWindowDays: integer('no_show_window_days').notNull().default(90),
  horizonDays: integer('horizon_days').notNull().default(14),
  seasonalHorizonDays: integer('seasonal_horizon_days').notNull().default(30),
  onlineMaxLineQty: integer('online_max_line_qty').notNull().default(30),
  onlineMaxTotalQty: integer('online_max_total_qty').notNull().default(60),
  walkinSafetyPermille: integer('walkin_safety_permille').notNull().default(50),
  laborEfficiencyPermille: integer('labor_efficiency_permille').notNull().default(850),
  targetMarginPermille: integer('target_margin_permille').notNull().default(200),
  supplierName: text('supplier_name').notNull().default(''),
  supplierEmail: text('supplier_email').notNull().default(''),
  contactPhone: text('contact_phone').notNull().default(''),
  address: text('address').notNull().default(''),
});

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    kind: text('kind').notNull().default('PERSON'),
    note: text('note').notNull().default(''),
    searchText: text('search_text').notNull(),
    createdByUserId: uuid('created_by_user_id'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('customers_tenant_phone_uq').on(t.tenantId, t.phone),
    check('customers_kind_ck', sql`${t.kind} in ('PERSON', 'BUSINESS')`),
  ],
);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull(),
    displayName: text('display_name').notNull(),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('users_tenant_email_uq').on(t.tenantId, t.email),
    check('users_role_ck', sql`${t.role} in ('OWNER', 'STAFF', 'BAKER', 'CUSTOMER')`),
  ],
);

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  createdAt: ts('created_at').notNull().defaultNow(),
  expiresAt: ts('expires_at').notNull(),
  lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
});

export const customerLinkRequests = pgTable(
  'customer_link_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'),
    createdAt: ts('created_at').notNull().defaultNow(),
    decidedAt: ts('decided_at'),
    decidedByUserId: uuid('decided_by_user_id'),
  },
  (t) => [check('customer_link_requests_status_ck', sql`${t.status} in ('PENDING', 'APPROVED', 'REJECTED')`)],
);
