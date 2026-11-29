import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { bakePrograms, resources, waves } from './operations';
import { tenants } from './platform';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const ingredients = pgTable(
  'ingredients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    unit: text('unit').notNull(),
    packSize: integer('pack_size').notNull(),
    packPriceHalers: integer('pack_price_halers').notNull(),
    minOrderPacks: integer('min_order_packs').notNull().default(1),
    safetyStock: integer('safety_stock').notNull().default(0),
    allergens: integer('allergens').array().notNull().default(sql`'{}'::integer[]`),
    storage: text('storage').notNull().default('DRY'),
    isPurchased: boolean('is_purchased').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('ingredients_tenant_code_uq').on(t.tenantId, t.code),
    check('ingredients_unit_ck', sql`${t.unit} in ('g', 'ml', 'pcs')`),
    check('ingredients_storage_ck', sql`${t.storage} in ('DRY', 'CHILLED', 'FROZEN')`),
  ],
);

export const ingredientPriceHistory = pgTable(
  'ingredient_price_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    ingredientId: uuid('ingredient_id')
      .notNull()
      .references(() => ingredients.id, { onDelete: 'cascade' }),
    validFrom: date('valid_from', { mode: 'string' }).notNull(),
    packPriceHalers: integer('pack_price_halers').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [unique('ingredient_price_history_uq').on(t.ingredientId, t.validFrom)],
);

export const intermediates = pgTable(
  'intermediates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    kind: text('kind').notNull(),
    yieldG: integer('yield_g').notNull(),
    mixerResourceId: uuid('mixer_resource_id').references(() => resources.id),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [
    unique('intermediates_tenant_code_uq').on(t.tenantId, t.code),
    check('intermediates_kind_ck', sql`${t.kind} in ('DOUGH', 'FILLING', 'TOPPING', 'STARTER')`),
  ],
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    description: text('description').notNull().default(''),
    weightG: integer('weight_g').notNull(),
    priceHalers: integer('price_halers').notNull(),
    vatPermille: integer('vat_permille').notNull().default(120),
    bakeProgramId: uuid('bake_program_id')
      .notNull()
      .references(() => bakePrograms.id),
    piecesPerUnit: integer('pieces_per_unit').notNull(),
    laborSeconds: integer('labor_seconds').notNull(),
    prepLaborSeconds: integer('prep_labor_seconds').notNull().default(0),
    prepDayBefore: boolean('prep_day_before').notNull().default(false),
    isBasic: boolean('is_basic').notNull().default(false),
    fillUpAllowed: boolean('fill_up_allowed').notNull().default(false),
    onlineReservable: boolean('online_reservable').notNull().default(true),
    seasonFrom: text('season_from'),
    seasonTo: text('season_to'),
    sortOrder: integer('sort_order').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('products_tenant_code_uq').on(t.tenantId, t.code),
    check('products_category_ck', sql`${t.category} in ('BREAD', 'ROLLS', 'SWEET', 'SEASONAL')`),
  ],
);

export const recipeLines = pgTable(
  'recipe_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    ownerType: text('owner_type').notNull(),
    ownerId: uuid('owner_id').notNull(),
    componentType: text('component_type').notNull(),
    ingredientId: uuid('ingredient_id').references(() => ingredients.id),
    intermediateId: uuid('intermediate_id').references(() => intermediates.id),
    quantity: integer('quantity').notNull(),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [
    check('recipe_lines_owner_type_ck', sql`${t.ownerType} in ('INTERMEDIATE', 'PRODUCT')`),
    check('recipe_lines_component_type_ck', sql`${t.componentType} in ('INGREDIENT', 'INTERMEDIATE')`),
    check(
      'recipe_lines_component_fk_ck',
      sql`(${t.componentType} = 'INGREDIENT' and ${t.ingredientId} is not null and ${t.intermediateId} is null) or (${t.componentType} = 'INTERMEDIATE' and ${t.intermediateId} is not null and ${t.ingredientId} is null)`,
    ),
    index('recipe_lines_owner_idx').on(t.ownerType, t.ownerId),
  ],
);

export const productWaves = pgTable(
  'product_waves',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    waveId: uuid('wave_id')
      .notNull()
      .references(() => waves.id),
  },
  (t) => [primaryKey({ columns: [t.productId, t.waveId] })],
);

export const productDefaults = pgTable(
  'product_defaults',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    weekday: integer('weekday').notNull(),
    waveId: uuid('wave_id')
      .notNull()
      .references(() => waves.id),
    quantity: integer('quantity').notNull(),
  },
  (t) => [primaryKey({ columns: [t.productId, t.weekday, t.waveId] })],
);

export const productPriceHistory = pgTable('product_price_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  validFrom: date('valid_from', { mode: 'string' }).notNull(),
  priceHalers: integer('price_halers').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});
