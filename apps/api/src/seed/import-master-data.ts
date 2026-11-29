import { addDays, LocalDate, normalizePhone, normalizeSearch, parseCzk, parseMinute, roundHalfUp, validateRecipeBook } from '@bakery/domain';
import type { RecipeBook } from '@bakery/domain';
import type { Db } from '@bakery/db';
import {
  bakePrograms,
  customers,
  ingredientPriceHistory,
  ingredients,
  intermediates,
  overheadEntries,
  pickupSlots,
  productDefaults,
  productWaves,
  products,
  recipeLines,
  resources,
  shifts,
  standingOrderLines,
  standingOrders,
  stockMovements,
  tenants,
  tenantSettings,
  users,
  waves,
} from '@bakery/db';
import { hashPassword } from '../auth/password';
import { and, eq } from 'drizzle-orm';
import { readCsv, readJson } from './seed-files';

interface TenantJsonSettings {
  timezone: string;
  openWeekdays: number[];
  opening: string;
  closing: string;
  planCutoff: string;
  orderReminder: string;
  orderDeadline: string;
  prepWindowStart: string;
  prepWindowEnd: string;
  sameDayLeadMinutes: number;
  noShowGraceMinutes: number;
  noShowBlockThreshold: number;
  noShowWindowDays: number;
  horizonDays: number;
  seasonalHorizonDays: number;
  onlineMaxLineQty: number;
  onlineMaxTotalQty: number;
  walkinSafetyPermille: number;
  laborEfficiencyPermille: number;
  targetMarginPermille: number;
  supplierName: string;
  supplierEmail: string;
  contactPhone: string;
  address: string;
}

interface TenantJsonUser {
  email: string;
  password: string;
  role: 'OWNER' | 'STAFF' | 'BAKER' | 'CUSTOMER';
  displayName: string;
  customer?: { name: string; phone: string; kind: 'PERSON' | 'BUSINESS' };
  customerCode?: string;
}

interface TenantJson {
  slug: string;
  name: string;
  settings: TenantJsonSettings;
  users: TenantJsonUser[];
}

function parseBool(value: string): boolean {
  return value === '1';
}

function parseList(value: string): string[] {
  return value === '' ? [] : value.split('|');
}

function parseAllergens(value: string): number[] {
  return value === '' ? [] : value.split('|').map((item) => Number(item));
}

function requireId(map: Map<string, string>, code: string, file: string): string {
  const id = map.get(code);
  if (!id) {
    throw new Error(`${file}: neznámý kód ${code}.`);
  }
  return id;
}

function monthOf(date: LocalDate): string {
  return date.slice(0, 7);
}

function previousMonth(month: string): string {
  const value = new Date(`${month}-01T00:00:00Z`);
  value.setUTCMonth(value.getUTCMonth() - 1);
  return value.toISOString().slice(0, 7);
}

export async function importMasterData(
  db: Db,
  opts: { slug: string; today: LocalDate; now: Date; stockAt: Date },
): Promise<{ tenantId: string; summary: Record<string, number> }> {
  const tenantJson = readJson<TenantJson>('tenant.json');
  const summary: Record<string, number> = {};

  const tenantId = await db.transaction(async (tx) => {
    const [tenant] = await tx.insert(tenants).values({ slug: opts.slug, name: tenantJson.name }).returning();
    const settings = tenantJson.settings;
    await tx.insert(tenantSettings).values({
      tenantId: tenant.id,
      timezone: settings.timezone,
      openWeekdays: settings.openWeekdays,
      openingMinute: parseMinute(settings.opening),
      closingMinute: parseMinute(settings.closing),
      planCutoffMinute: parseMinute(settings.planCutoff),
      orderReminderMinute: parseMinute(settings.orderReminder),
      orderDeadlineMinute: parseMinute(settings.orderDeadline),
      prepWindowStartMinute: parseMinute(settings.prepWindowStart),
      prepWindowEndMinute: parseMinute(settings.prepWindowEnd),
      sameDayLeadMinutes: settings.sameDayLeadMinutes,
      noShowGraceMinutes: settings.noShowGraceMinutes,
      noShowBlockThreshold: settings.noShowBlockThreshold,
      noShowWindowDays: settings.noShowWindowDays,
      horizonDays: settings.horizonDays,
      seasonalHorizonDays: settings.seasonalHorizonDays,
      onlineMaxLineQty: settings.onlineMaxLineQty,
      onlineMaxTotalQty: settings.onlineMaxTotalQty,
      walkinSafetyPermille: settings.walkinSafetyPermille,
      laborEfficiencyPermille: settings.laborEfficiencyPermille,
      targetMarginPermille: settings.targetMarginPermille,
      supplierName: settings.supplierName,
      supplierEmail: settings.supplierEmail,
      contactPhone: settings.contactPhone,
      address: settings.address,
    });
    summary.tenants = 1;
    summary.tenantSettings = 1;

    const resourceIds = new Map<string, string>();
    for (const row of readCsv('resources.csv')) {
      const [created] = await tx
        .insert(resources)
        .values({
          tenantId: tenant.id,
          code: row.code,
          name: row.name,
          kind: row.kind,
          capacityUnits: Number(row.capacity_units),
          cycleMinutes: Number(row.cycle_minutes),
          efficiencyPermille: Number(row.efficiency_permille),
          note: row.note,
          sortOrder: Number(row.sort_order),
        })
        .returning();
      resourceIds.set(row.code, created.id);
    }
    summary.resources = resourceIds.size;

    const programIds = new Map<string, string>();
    for (const row of readCsv('bake_programs.csv')) {
      const [created] = await tx
        .insert(bakePrograms)
        .values({
          tenantId: tenant.id,
          code: row.code,
          name: row.name,
          resourceId: requireId(resourceIds, row.resource_code, 'bake_programs.csv'),
          cycleMinutes: Number(row.cycle_minutes),
          sortOrder: Number(row.sort_order),
        })
        .returning();
      programIds.set(row.code, created.id);
    }
    summary.bakePrograms = programIds.size;

    const waveIds = new Map<string, string>();
    for (const row of readCsv('waves.csv')) {
      const [created] = await tx
        .insert(waves)
        .values({
          tenantId: tenant.id,
          code: row.code,
          name: row.name,
          startMinute: parseMinute(row.start),
          ovenStartMinute: parseMinute(row.oven_start),
          readyMinute: parseMinute(row.ready),
          sortOrder: Number(row.sort_order),
        })
        .returning();
      waveIds.set(row.code, created.id);
    }
    summary.waves = waveIds.size;

    const slotIds = new Map<number, string>();
    for (const row of readCsv('slots.csv')) {
      const startMinute = parseMinute(row.start);
      const [created] = await tx
        .insert(pickupSlots)
        .values({
          tenantId: tenant.id,
          startMinute,
          endMinute: parseMinute(row.end),
          sortOrder: Number(row.sort_order),
        })
        .returning();
      slotIds.set(startMinute, created.id);
    }
    summary.slots = slotIds.size;

    const shiftRows = readCsv('shifts.csv');
    await tx.insert(shifts).values(
      shiftRows.map((row) => ({
        tenantId: tenant.id,
        weekday: Number(row.weekday),
        startMinute: parseMinute(row.start),
        endMinute: parseMinute(row.end),
        bakers: Number(row.bakers),
      })),
    );
    summary.shifts = shiftRows.length;

    const ingredientRows = readCsv('ingredients.csv');
    const ingredientIds = new Map<string, string>();
    const ingredientCodesById = new Map<string, string>();
    for (const row of ingredientRows) {
      const [created] = await tx
        .insert(ingredients)
        .values({
          tenantId: tenant.id,
          code: row.code,
          name: row.name,
          unit: row.unit,
          packSize: Number(row.pack_size),
          packPriceHalers: parseCzk(row.pack_price_kc),
          minOrderPacks: Number(row.min_order_packs),
          safetyStock: Number(row.safety_stock),
          allergens: parseAllergens(row.allergens),
          storage: row.storage,
          isPurchased: parseBool(row.is_purchased),
          isActive: true,
        })
        .returning();
      ingredientIds.set(row.code, created.id);
      ingredientCodesById.set(created.id, row.code);
    }
    summary.ingredients = ingredientIds.size;

    const historyRows = readCsv('ingredient_price_history.csv');
    const historyByIngredient = new Map<string, { date: LocalDate; packPriceHalers: number }[]>();
    for (const row of historyRows) {
      const ingredientId = requireId(ingredientIds, row.ingredient_code, 'ingredient_price_history.csv');
      const validFrom = addDays(opts.today, Number(row.days_offset));
      const packPriceHalers = parseCzk(row.pack_price_kc);
      await tx.insert(ingredientPriceHistory).values({
        tenantId: tenant.id,
        ingredientId,
        validFrom,
        packPriceHalers,
      });
      const list = historyByIngredient.get(ingredientId) ?? [];
      list.push({ date: validFrom, packPriceHalers });
      historyByIngredient.set(ingredientId, list);
    }
    summary.ingredientPriceHistory = historyRows.length;

    for (const [ingredientId, rows] of historyByIngredient) {
      const effective = rows
        .filter((row) => row.date <= opts.today)
        .sort((a, b) => a.date.localeCompare(b.date))
        .at(-1);
      if (effective) {
        await tx
          .update(ingredients)
          .set({ packPriceHalers: effective.packPriceHalers })
          .where(and(eq(ingredients.tenantId, tenant.id), eq(ingredients.id, ingredientId)));
      }
    }

    const intermediateRows = readCsv('intermediates.csv');
    const intermediateIds = new Map<string, string>();
    for (const row of intermediateRows) {
      const mixerResourceId = row.mixer_code === '' ? null : requireId(resourceIds, row.mixer_code, 'intermediates.csv');
      const [created] = await tx
        .insert(intermediates)
        .values({
          tenantId: tenant.id,
          code: row.code,
          name: row.name,
          kind: row.kind,
          yieldG: Number(row.yield_g),
          mixerResourceId,
          isActive: true,
        })
        .returning();
      intermediateIds.set(row.code, created.id);
    }
    summary.intermediates = intermediateIds.size;

    const productRows = readCsv('products.csv');
    const productIds = new Map<string, string>();
    let productWaveCount = 0;
    for (const row of productRows) {
      const [created] = await tx
        .insert(products)
        .values({
          tenantId: tenant.id,
          code: row.code,
          name: row.name,
          category: row.category,
          description: row.description,
          weightG: Number(row.weight_g),
          priceHalers: parseCzk(row.moc_kc),
          vatPermille: Number(row.vat_permille),
          bakeProgramId: requireId(programIds, row.program_code, 'products.csv'),
          piecesPerUnit: Number(row.pieces_per_unit),
          laborSeconds: Number(row.labor_seconds),
          prepLaborSeconds: Number(row.prep_labor_seconds),
          prepDayBefore: parseBool(row.prep_day_before),
          isBasic: parseBool(row.is_basic),
          fillUpAllowed: parseBool(row.fill_up_allowed),
          onlineReservable: parseBool(row.online_reservable),
          seasonFrom: row.season_from === '' ? null : row.season_from,
          seasonTo: row.season_to === '' ? null : row.season_to,
          sortOrder: Number(row.sort_order),
          isActive: true,
        })
        .returning();
      productIds.set(row.code, created.id);

      for (const waveCode of parseList(row.waves)) {
        await tx.insert(productWaves).values({
          tenantId: tenant.id,
          productId: created.id,
          waveId: requireId(waveIds, waveCode, 'products.csv'),
        });
        productWaveCount += 1;
      }
    }
    summary.products = productIds.size;
    summary.productWaves = productWaveCount;

    const defaultRows = readCsv('product_defaults.csv');
    if (defaultRows.length > 0) {
      await tx.insert(productDefaults).values(
        defaultRows.map((row) => ({
          tenantId: tenant.id,
          productId: requireId(productIds, row.product_code, 'product_defaults.csv'),
          weekday: Number(row.weekday),
          waveId: requireId(waveIds, row.wave_code, 'product_defaults.csv'),
          quantity: Number(row.quantity),
        })),
      );
    }
    summary.productDefaults = defaultRows.length;

    const recipeRows = readCsv('recipe_lines.csv');
    const book: RecipeBook = { ingredients: {}, intermediates: {}, products: {} };
    for (const row of ingredientRows) {
      book.ingredients[ingredientIds.get(row.code)!] = {
        id: ingredientIds.get(row.code)!,
        code: row.code,
        name: row.name,
        unit: row.unit as 'g' | 'ml' | 'pcs',
        packSize: Number(row.pack_size),
        packPriceHalers: parseCzk(row.pack_price_kc),
        allergens: parseAllergens(row.allergens),
        isPurchased: parseBool(row.is_purchased),
      };
    }
    for (const row of intermediateRows) {
      book.intermediates[intermediateIds.get(row.code)!] = {
        id: intermediateIds.get(row.code)!,
        code: row.code,
        name: row.name,
        kind: row.kind as 'DOUGH' | 'FILLING' | 'TOPPING' | 'STARTER',
        yieldG: Number(row.yield_g),
        mixerResourceId: row.mixer_code === '' ? null : resourceIds.get(row.mixer_code)!,
        lines: [],
      };
    }
    for (const row of productRows) {
      book.products[productIds.get(row.code)!] = { id: productIds.get(row.code)!, lines: [] };
    }

    for (let index = 0; index < recipeRows.length; index += 1) {
      const row = recipeRows[index];
      const intermediateOwner = intermediateIds.get(row.owner_code);
      const productOwner = productIds.get(row.owner_code);
      if (!intermediateOwner && !productOwner) {
        throw new Error(`recipe_lines.csv řádek ${index + 2}: neznámý vlastník ${row.owner_code}.`);
      }
      const ingredientId = ingredientIds.get(row.component_code);
      const intermediateId = intermediateIds.get(row.component_code);
      if (!ingredientId && !intermediateId) {
        throw new Error(`recipe_lines.csv řádek ${index + 2}: neznámá složka ${row.component_code}.`);
      }
      if (ingredientId && intermediateId) {
        throw new Error(`recipe_lines.csv řádek ${index + 2}: nejednoznačný kód ${row.component_code}.`);
      }

      const component = {
        ingredientId: ingredientId ?? null,
        intermediateId: intermediateId ?? null,
      };
      const ownerType = intermediateOwner ? 'INTERMEDIATE' : 'PRODUCT';
      const ownerId = (intermediateOwner ?? productOwner)!;
      await tx.insert(recipeLines).values({
        tenantId: tenant.id,
        ownerType,
        ownerId,
        componentType: ingredientId ? 'INGREDIENT' : 'INTERMEDIATE',
        ingredientId: component.ingredientId,
        intermediateId: component.intermediateId,
        quantity: Number(row.quantity),
        sortOrder: Number(row.sort_order),
      });

      const bookComponent = {
        type: ingredientId ? ('INGREDIENT' as const) : ('INTERMEDIATE' as const),
        id: (ingredientId ?? intermediateId)!,
        quantity: Number(row.quantity),
      };
      if (ownerType === 'INTERMEDIATE') {
        book.intermediates[ownerId].lines.push(bookComponent);
      } else {
        book.products[ownerId].lines.push(bookComponent);
      }
    }
    summary.recipeLines = recipeRows.length;

    const validationErrors = validateRecipeBook(book);
    if (validationErrors.length > 0) {
      throw new Error(`Recepty nejsou platné: ${validationErrors.join('; ')}`);
    }

    const customerRows = readCsv('customers_b2b.csv');
    const customerIds = new Map<string, string>();
    for (const row of customerRows) {
      const phone = normalizePhone(row.phone);
      if (!phone) {
        throw new Error(`customers_b2b.csv: neplatný telefon ${row.phone}.`);
      }
      const phoneDigits = phone.replace(/\D/g, '');
      const [created] = await tx
        .insert(customers)
        .values({
          tenantId: tenant.id,
          name: row.name,
          phone,
          email: row.email,
          kind: 'BUSINESS',
          note: row.note,
          searchText: normalizeSearch(`${row.name} ${phoneDigits} ${row.email}`),
          createdByUserId: null,
        })
        .returning();
      customerIds.set(row.code, created.id);
    }
    summary.customers = customerIds.size;

    let userCount = 0;
    for (const user of tenantJson.users) {
      let customerId: string | null = null;
      if (user.customer) {
        const phone = normalizePhone(user.customer.phone);
        if (!phone) {
          throw new Error(`tenant.json: neplatný telefon ${user.customer.phone}.`);
        }
        const phoneDigits = phone.replace(/\D/g, '');
        const [created] = await tx
          .insert(customers)
          .values({
            tenantId: tenant.id,
            name: user.customer.name,
            phone,
            email: user.email,
            kind: user.customer.kind,
            note: '',
            searchText: normalizeSearch(`${user.customer.name} ${phoneDigits} ${user.email}`),
            createdByUserId: null,
          })
          .returning();
        customerId = created.id;
      } else if (user.customerCode) {
        customerId = requireId(customerIds, user.customerCode, 'tenant.json');
      }

      await tx.insert(users).values({
        tenantId: tenant.id,
        email: user.email.toLowerCase(),
        passwordHash: await hashPassword(user.password),
        role: user.role,
        displayName: user.displayName,
        customerId,
        isActive: true,
      });
      userCount += 1;
    }
    summary.users = userCount;

    const standingRows = readCsv('standing_orders.csv');
    const groups = new Map<string, typeof standingRows>();
    for (const row of standingRows) {
      const key = `${row.customer_code}|${row.slot_start}`;
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }
    let standingLineCount = 0;
    for (const [key, rows] of groups) {
      const first = rows[0];
      const [customerCode, slotStart] = key.split('|');
      const slotId = slotIds.get(parseMinute(slotStart));
      if (!slotId) {
        throw new Error(`standing_orders.csv: neznámé okno ${slotStart}.`);
      }
      const [created] = await tx
        .insert(standingOrders)
        .values({
          tenantId: tenant.id,
          customerId: requireId(customerIds, customerCode, 'standing_orders.csv'),
          slotId,
          weekdays: parseList(first.weekdays).map((value) => Number(value)),
          validFrom: addDays(opts.today, -120),
          validTo: null,
          isActive: true,
          note: '',
        })
        .returning();
      for (const row of rows) {
        await tx.insert(standingOrderLines).values({
          tenantId: tenant.id,
          standingOrderId: created.id,
          productId: requireId(productIds, row.product_code, 'standing_orders.csv'),
          quantity: Number(row.quantity),
        });
        standingLineCount += 1;
      }
    }
    summary.standingOrders = groups.size;
    summary.standingOrderLines = standingLineCount;

    const overheadRows = readCsv('overheads.csv');
    const currentMonth = monthOf(opts.today);
    const months = [3, 2, 1, 0].map((back) => {
      let month = currentMonth;
      for (let step = 0; step < back; step += 1) {
        month = previousMonth(month);
      }
      return month;
    });
    const energyMultipliers = [1.04, 0.97, 1.0, 1.0];
    let overheadCount = 0;
    for (let index = 0; index < months.length; index += 1) {
      for (const row of overheadRows) {
        const base = parseCzk(row.amount_kc);
        const amount = row.category === 'ENERGY' ? roundHalfUp(base * energyMultipliers[index]) : base;
        await tx.insert(overheadEntries).values({
          tenantId: tenant.id,
          month: months[index],
          category: row.category,
          amountHalers: amount,
        });
        overheadCount += 1;
      }
    }
    summary.overheadEntries = overheadCount;

    let stockCount = 0;
    for (const row of ingredientRows) {
      if (!parseBool(row.is_purchased)) {
        continue;
      }
      await tx.insert(stockMovements).values({
        tenantId: tenant.id,
        ingredientId: ingredientIds.get(row.code)!,
        at: opts.stockAt,
        type: 'ADJUSTMENT',
        quantity: 3 * Number(row.safety_stock),
        reference: '',
        note: 'Počáteční stav',
        userId: null,
      });
      stockCount += 1;
    }
    summary.stockMovements = stockCount;

    return tenant.id;
  });

  return { tenantId, summary };
}
