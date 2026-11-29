import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { ingredients } from './catalog';
import { tenants } from './platform';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    ingredientId: uuid('ingredient_id')
      .notNull()
      .references(() => ingredients.id, { onDelete: 'cascade' }),
    at: ts('at').notNull().defaultNow(),
    type: text('type').notNull(),
    quantity: integer('quantity').notNull(),
    reference: text('reference').notNull().default(''),
    note: text('note').notNull().default(''),
    userId: uuid('user_id'),
  },
  (t) => [
    index('stock_movements_tenant_ingredient_idx').on(t.tenantId, t.ingredientId),
    check('stock_movements_type_ck', sql`${t.type} in ('RECEIPT', 'CONSUMPTION', 'ADJUSTMENT', 'WRITE_OFF')`),
  ],
);

export const consumptionPostings = pgTable(
  'consumption_postings',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    cycleDeliveryDate: date('cycle_delivery_date', { mode: 'string' }).notNull(),
    postedAt: ts('posted_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.cycleDeliveryDate] })],
);

export const purchaseOrders = pgTable(
  'purchase_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    deliveryDate: date('delivery_date', { mode: 'string' }).notNull(),
    status: text('status').notNull().default('DRAFT'),
    totalHalers: integer('total_halers').notNull().default(0),
    createdAt: ts('created_at').notNull().defaultNow(),
    sentAt: ts('sent_at'),
    sentBy: uuid('sent_by'),
    receivedAt: ts('received_at'),
    receivedBy: uuid('received_by'),
    reminderSentAt: ts('reminder_sent_at'),
  },
  (t) => [
    unique('purchase_orders_tenant_date_uq').on(t.tenantId, t.deliveryDate),
    check('purchase_orders_status_ck', sql`${t.status} in ('DRAFT', 'SENT', 'RECEIVED')`),
  ],
);

export const purchaseOrderLines = pgTable('purchase_order_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  purchaseOrderId: uuid('purchase_order_id')
    .notNull()
    .references(() => purchaseOrders.id, { onDelete: 'cascade' }),
  ingredientId: uuid('ingredient_id')
    .notNull()
    .references(() => ingredients.id),
  needQty: integer('need_qty').notNull(),
  projectedStock: integer('projected_stock').notNull(),
  safetyStock: integer('safety_stock').notNull(),
  packs: integer('packs').notNull(),
  packSize: integer('pack_size').notNull(),
  quantity: integer('quantity').notNull(),
  packPriceHalers: integer('pack_price_halers').notNull(),
  lineTotalHalers: integer('line_total_halers').notNull(),
  receivedQty: integer('received_qty'),
});

export const overheadEntries = pgTable(
  'overhead_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    month: text('month').notNull(),
    category: text('category').notNull(),
    amountHalers: integer('amount_halers').notNull(),
  },
  (t) => [
    unique('overhead_entries_tenant_month_category_uq').on(t.tenantId, t.month, t.category),
    check(
      'overhead_entries_category_ck',
      sql`${t.category} in ('WAGES', 'OWNER_WAGE', 'ENERGY', 'LEASING', 'RENT', 'OTHER')`,
    ),
  ],
);
