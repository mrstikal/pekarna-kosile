import { Inject, Injectable } from '@nestjs/common';
import {
  BakeProgramInput,
  ExceptionInput,
  OperationsDto,
  ResourceInput,
  SettingsInput,
  ShiftsInput,
  SlotsInput,
  WaveInput,
} from '@bakery/contracts';
import type { Db } from '@bakery/db';
import {
  bakePrograms,
  calendarExceptions,
  pickupSlots,
  resources,
  shifts,
  tenantSettings,
  waves,
} from '@bakery/db';
import type { SettingsRow } from '../auth/request-context';
import { and, asc, eq, gte } from 'drizzle-orm';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';

function minusDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}

function settingsDto(row: SettingsRow): OperationsDto['settings'] {
  return {
    timezone: row.timezone,
    openWeekdays: row.openWeekdays,
    openingMinute: row.openingMinute,
    closingMinute: row.closingMinute,
    planCutoffMinute: row.planCutoffMinute,
    orderReminderMinute: row.orderReminderMinute,
    orderDeadlineMinute: row.orderDeadlineMinute,
    prepWindowStartMinute: row.prepWindowStartMinute,
    prepWindowEndMinute: row.prepWindowEndMinute,
    sameDayLeadMinutes: row.sameDayLeadMinutes,
    noShowGraceMinutes: row.noShowGraceMinutes,
    noShowBlockThreshold: row.noShowBlockThreshold,
    noShowWindowDays: row.noShowWindowDays,
    horizonDays: row.horizonDays,
    seasonalHorizonDays: row.seasonalHorizonDays,
    onlineMaxLineQty: row.onlineMaxLineQty,
    onlineMaxTotalQty: row.onlineMaxTotalQty,
    walkinSafetyPermille: row.walkinSafetyPermille,
    laborEfficiencyPermille: row.laborEfficiencyPermille,
    targetMarginPermille: row.targetMarginPermille,
    supplierName: row.supplierName,
    supplierEmail: row.supplierEmail,
    contactPhone: row.contactPhone,
    address: row.address,
  };
}

@Injectable()
export class OperationsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async getOperations(tenantId: string, today: string): Promise<OperationsDto> {
    const settingsRows = await this.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    if (!settingsRows[0]) {
      throw AppError.notFound('Pekárna');
    }

    const resourceRows = await this.db
      .select()
      .from(resources)
      .where(eq(resources.tenantId, tenantId))
      .orderBy(asc(resources.sortOrder));
    const programRows = await this.db
      .select()
      .from(bakePrograms)
      .where(eq(bakePrograms.tenantId, tenantId))
      .orderBy(asc(bakePrograms.sortOrder));
    const waveRows = await this.db
      .select()
      .from(waves)
      .where(eq(waves.tenantId, tenantId))
      .orderBy(asc(waves.sortOrder));
    const slotRows = await this.db
      .select()
      .from(pickupSlots)
      .where(eq(pickupSlots.tenantId, tenantId))
      .orderBy(asc(pickupSlots.sortOrder));
    const shiftRows = await this.db
      .select()
      .from(shifts)
      .where(eq(shifts.tenantId, tenantId))
      .orderBy(asc(shifts.weekday), asc(shifts.startMinute));
    const exceptionRows = await this.db
      .select()
      .from(calendarExceptions)
      .where(
        and(
          eq(calendarExceptions.tenantId, tenantId),
          gte(calendarExceptions.date, minusDays(today, 30)),
        ),
      )
      .orderBy(asc(calendarExceptions.date));

    return {
      settings: settingsDto(settingsRows[0]),
      resources: resourceRows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        kind: row.kind,
        capacityUnits: row.capacityUnits,
        cycleMinutes: row.cycleMinutes,
        efficiencyPermille: row.efficiencyPermille,
        note: row.note,
        sortOrder: row.sortOrder,
      })),
      bakePrograms: programRows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        resourceId: row.resourceId,
        cycleMinutes: row.cycleMinutes,
        sortOrder: row.sortOrder,
      })),
      waves: waveRows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        startMinute: row.startMinute,
        ovenStartMinute: row.ovenStartMinute,
        readyMinute: row.readyMinute,
        sortOrder: row.sortOrder,
      })),
      slots: slotRows.map((row) => ({
        id: row.id,
        startMinute: row.startMinute,
        endMinute: row.endMinute,
        sortOrder: row.sortOrder,
      })),
      shifts: shiftRows.map((row) => ({
        id: row.id,
        weekday: row.weekday,
        startMinute: row.startMinute,
        endMinute: row.endMinute,
        bakers: row.bakers,
      })),
      exceptions: exceptionRows.map((row) => ({
        id: row.id,
        date: row.date,
        isOpen: row.isOpen,
        note: row.note,
      })),
    };
  }

  async updateSettings(tenantId: string, input: SettingsInput, today: string): Promise<OperationsDto> {
    await this.db.update(tenantSettings).set(input).where(eq(tenantSettings.tenantId, tenantId));
    return this.getOperations(tenantId, today);
  }

  async updateResource(
    tenantId: string,
    id: string,
    input: ResourceInput,
    today: string,
  ): Promise<OperationsDto> {
    const rows = await this.db
      .select()
      .from(resources)
      .where(and(eq(resources.tenantId, tenantId), eq(resources.id, id)))
      .limit(1);
    if (!rows[0]) {
      throw AppError.notFound('Prostředek');
    }
    if ((rows[0].kind === 'OVEN' || rows[0].kind === 'FRYER') && input.capacityUnits < 1) {
      throw AppError.validation([
        { path: 'capacityUnits', message: 'Kapacita pece nebo fritézy musí být alespoň 1.' },
      ]);
    }
    await this.db
      .update(resources)
      .set({
        name: input.name,
        capacityUnits: input.capacityUnits,
        cycleMinutes: input.cycleMinutes,
        efficiencyPermille: input.efficiencyPermille,
        note: input.note,
      })
      .where(and(eq(resources.tenantId, tenantId), eq(resources.id, id)));
    return this.getOperations(tenantId, today);
  }

  async updateBakeProgram(
    tenantId: string,
    id: string,
    input: BakeProgramInput,
    today: string,
  ): Promise<OperationsDto> {
    const rows = await this.db
      .select()
      .from(bakePrograms)
      .where(and(eq(bakePrograms.tenantId, tenantId), eq(bakePrograms.id, id)))
      .limit(1);
    if (!rows[0]) {
      throw AppError.notFound('Program pečení');
    }
    await this.db
      .update(bakePrograms)
      .set({ name: input.name, cycleMinutes: input.cycleMinutes })
      .where(and(eq(bakePrograms.tenantId, tenantId), eq(bakePrograms.id, id)));
    return this.getOperations(tenantId, today);
  }

  async updateWave(tenantId: string, id: string, input: WaveInput, today: string): Promise<OperationsDto> {
    const rows = await this.db
      .select()
      .from(waves)
      .where(and(eq(waves.tenantId, tenantId), eq(waves.id, id)))
      .limit(1);
    if (!rows[0]) {
      throw AppError.notFound('Vlna');
    }
    await this.db
      .update(waves)
      .set({
        name: input.name,
        startMinute: input.startMinute,
        ovenStartMinute: input.ovenStartMinute,
        readyMinute: input.readyMinute,
      })
      .where(and(eq(waves.tenantId, tenantId), eq(waves.id, id)));
    return this.getOperations(tenantId, today);
  }

  async updateSlots(tenantId: string, input: SlotsInput, today: string): Promise<OperationsDto> {
    const existing = await this.db.select().from(pickupSlots).where(eq(pickupSlots.tenantId, tenantId));
    const existingIds = new Set(existing.map((row) => row.id));
    for (const slot of input.slots) {
      if (!existingIds.has(slot.id)) {
        throw AppError.validation([{ path: 'slots', message: 'Výdejní okno nebylo nalezeno.' }]);
      }
    }

    const changed = new Map(input.slots.map((slot) => [slot.id, slot]));
    const merged = existing
      .map((row) => {
        const update = changed.get(row.id);
        return update
          ? { id: row.id, startMinute: update.startMinute, endMinute: update.endMinute }
          : { id: row.id, startMinute: row.startMinute, endMinute: row.endMinute };
      })
      .sort((a, b) => a.startMinute - b.startMinute);
    for (let index = 1; index < merged.length; index += 1) {
      if (merged[index].startMinute < merged[index - 1].endMinute) {
        throw AppError.validation([{ path: 'slots', message: 'Výdejní okna se nesmí překrývat.' }]);
      }
    }

    await this.db.transaction(async (tx) => {
      for (const slot of changed.values()) {
        await tx
          .update(pickupSlots)
          .set({ startMinute: slot.startMinute, endMinute: slot.endMinute })
          .where(and(eq(pickupSlots.tenantId, tenantId), eq(pickupSlots.id, slot.id)));
      }
    });
    return this.getOperations(tenantId, today);
  }

  async updateShifts(tenantId: string, input: ShiftsInput, today: string): Promise<OperationsDto> {
    await this.db.transaction(async (tx) => {
      await tx.delete(shifts).where(eq(shifts.tenantId, tenantId));
      if (input.shifts.length > 0) {
        await tx.insert(shifts).values(input.shifts.map((shift) => ({ tenantId, ...shift })));
      }
    });
    return this.getOperations(tenantId, today);
  }

  async upsertException(tenantId: string, input: ExceptionInput, today: string): Promise<OperationsDto> {
    await this.db
      .insert(calendarExceptions)
      .values({ tenantId, date: input.date, isOpen: input.isOpen, note: input.note })
      .onConflictDoUpdate({
        target: [calendarExceptions.tenantId, calendarExceptions.date],
        set: { isOpen: input.isOpen, note: input.note },
      });
    return this.getOperations(tenantId, today);
  }

  async deleteException(tenantId: string, date: string, today: string): Promise<OperationsDto> {
    await this.db
      .delete(calendarExceptions)
      .where(and(eq(calendarExceptions.tenantId, tenantId), eq(calendarExceptions.date, date)));
    return this.getOperations(tenantId, today);
  }
}
