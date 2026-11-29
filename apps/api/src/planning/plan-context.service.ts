import { Inject, Injectable } from '@nestjs/common';
import type {
  BakeProgramDef,
  CalendarConfig,
  IntermediateDef,
  PlanContext,
  ProductPlanDef,
  RecipeBook,
  ResourceDef,
  ShiftDef,
  SlotDef,
  WaveDef,
} from '@bakery/domain';
import {
  bakePrograms,
  calendarExceptions,
  pickupSlots,
  productWaves,
  products,
  resources,
  shifts,
  tenantSettings,
  waves,
} from '@bakery/db';
import type { Db, Tx } from '@bakery/db';
import { and, eq } from 'drizzle-orm';
import type { SettingsRow } from '../auth/request-context';
import { RecipeBookService } from '../catalog/recipe-book.service';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';
import { TenantService } from '../tenancy/tenant.service';

export interface PlanContextBundle {
  ctx: PlanContext;
  book: RecipeBook;
  slots: SlotDef[];
  productsById: Map<string, ProductPlanDef>;
  intermediatesById: Map<string, IntermediateDef>;
  settingsRow: SettingsRow;
}

@Injectable()
export class PlanContextService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly recipeBook: RecipeBookService,
    private readonly tenantService: TenantService,
  ) {}

  async load(tenantId: string, tx?: Tx): Promise<PlanContextBundle> {
    const db = tx ?? this.db;
    const settingsRows = await db.select().from(tenantSettings).where(eq(tenantSettings.tenantId, tenantId)).limit(1);
    const productRows = await db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.isActive, true)));
    const waveRows = await db.select().from(waves).where(eq(waves.tenantId, tenantId));
    const programRows = await db.select().from(bakePrograms).where(eq(bakePrograms.tenantId, tenantId));
    const resourceRows = await db.select().from(resources).where(eq(resources.tenantId, tenantId));
    const shiftRows = await db.select().from(shifts).where(eq(shifts.tenantId, tenantId));
    const exceptionRows = await db
      .select()
      .from(calendarExceptions)
      .where(eq(calendarExceptions.tenantId, tenantId));
    const slotRows = await db.select().from(pickupSlots).where(eq(pickupSlots.tenantId, tenantId));
    const waveLinks = await db.select().from(productWaves).where(eq(productWaves.tenantId, tenantId));

    const settingsRow = settingsRows[0];
    if (!settingsRow) {
      throw AppError.notFound('Pekárna');
    }

    const book = await this.recipeBook.load(tenantId, tx);

    const waveDefs: WaveDef[] = waveRows
      .map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        startMinute: row.startMinute,
        ovenStartMinute: row.ovenStartMinute,
        readyMinute: row.readyMinute,
        sortOrder: row.sortOrder,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const waveSort = new Map(waveDefs.map((wave) => [wave.id, wave.sortOrder]));
    const activeIds = new Set(productRows.map((row) => row.id));
    const productWaveIds = new Map<string, string[]>();
    for (const link of waveLinks) {
      if (!activeIds.has(link.productId)) {
        continue;
      }
      const list = productWaveIds.get(link.productId) ?? [];
      list.push(link.waveId);
      productWaveIds.set(link.productId, list);
    }

    const productsById = new Map<string, ProductPlanDef>();
    for (const row of productRows) {
      const waveIds = (productWaveIds.get(row.id) ?? []).sort(
        (a, b) => (waveSort.get(a) ?? 0) - (waveSort.get(b) ?? 0),
      );
      productsById.set(row.id, {
        id: row.id,
        code: row.code,
        name: row.name,
        category: row.category as ProductPlanDef['category'],
        programId: row.bakeProgramId,
        piecesPerUnit: row.piecesPerUnit,
        laborSeconds: row.laborSeconds,
        prepLaborSeconds: row.prepLaborSeconds,
        prepDayBefore: row.prepDayBefore,
        isBasic: row.isBasic,
        fillUpAllowed: row.fillUpAllowed,
        onlineReservable: row.onlineReservable,
        isActive: row.isActive,
        seasonFrom: row.seasonFrom,
        seasonTo: row.seasonTo,
        sortOrder: row.sortOrder,
        waveIds,
      });
    }

    const programs: BakeProgramDef[] = programRows
      .map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        resourceId: row.resourceId,
        cycleMinutes: row.cycleMinutes,
        sortOrder: row.sortOrder,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const resourcesById: ResourceDef[] = resourceRows
      .map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        kind: row.kind as ResourceDef['kind'],
        capacityUnits: row.capacityUnits,
        cycleMinutes: row.cycleMinutes,
        efficiencyPermille: row.efficiencyPermille,
        sortOrder: row.sortOrder,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const shiftDefs: ShiftDef[] = shiftRows.map((row) => ({
      weekday: row.weekday,
      startMinute: row.startMinute,
      endMinute: row.endMinute,
      bakers: row.bakers,
    }));

    const calendar: CalendarConfig = {
      openWeekdays: settingsRow.openWeekdays,
      exceptions: exceptionRows.map((row) => ({ date: row.date, isOpen: row.isOpen, note: row.note })),
    };

    const ctx: PlanContext = {
      products: [...productsById.values()].sort((a, b) => a.sortOrder - b.sortOrder),
      programs,
      resources: resourcesById,
      waves: waveDefs,
      shifts: shiftDefs,
      settings: this.tenantService.toOperationsSettings(settingsRow),
      calendar,
    };

    const slots: SlotDef[] = slotRows
      .map((row) => ({
        id: row.id,
        startMinute: row.startMinute,
        endMinute: row.endMinute,
        sortOrder: row.sortOrder,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const intermediatesById = new Map<string, IntermediateDef>(
      Object.entries(book.intermediates),
    );

    return { ctx, book, slots, productsById, intermediatesById, settingsRow };
  }
}
