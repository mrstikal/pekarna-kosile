import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { tenants } from './platform';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const emailOutbox = pgTable(
  'email_outbox',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    toAddress: text('to_address').notNull(),
    subject: text('subject').notNull(),
    bodyText: text('body_text').notNull(),
    kind: text('kind').notNull(),
    relatedId: uuid('related_id'),
    transport: text('transport').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
    deliveredAt: ts('delivered_at'),
    deliveryAttempts: integer('delivery_attempts').notNull().default(0),
  },
  (t) => [check('email_outbox_transport_ck', sql`${t.transport} in ('outbox', 'smtp')`)],
);

export const jobRuns = pgTable(
  'job_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    ranAt: ts('ran_at').notNull().defaultNow(),
  },
  (t) => [unique('job_runs_tenant_key_uq').on(t.tenantId, t.key)],
);

export const demoResets = pgTable('demo_resets', {
  id: uuid('id').primaryKey().defaultRandom(),
  startedAt: ts('started_at').notNull().defaultNow(),
  finishedAt: ts('finished_at'),
  error: text('error'),
});
