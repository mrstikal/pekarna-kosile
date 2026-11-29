import { isOpenDay } from './calendar';
import { addDays, LocalDate, weekday } from './time';
import type { PlanContext, ProductPlanDef, ResourceDef, WaveDef } from './types';

export function isInSeason(date: LocalDate, seasonFrom: string | null, seasonTo: string | null): boolean {
  if (!seasonFrom || !seasonTo) {
    return true;
  }
  const monthDay = date.slice(5);
  if (seasonFrom <= seasonTo) {
    return monthDay >= seasonFrom && monthDay <= seasonTo;
  }
  return monthDay >= seasonFrom || monthDay <= seasonTo;
}

export function ovenMinutesAvailable(wave: WaveDef, resource: ResourceDef): number {
  return Math.floor(((wave.readyMinute - wave.ovenStartMinute) * resource.efficiencyPermille) / 1000);
}

export function laborMinutesAvailable(date: LocalDate, ctx: PlanContext): number {
  if (!isOpenDay(date, ctx.calendar)) {
    return 0;
  }
  const day = weekday(date);
  const minutes = ctx.shifts
    .filter((shift) => shift.weekday === day)
    .reduce((total, shift) => total + (shift.endMinute - shift.startMinute) * shift.bakers, 0);
  return Math.floor((minutes * ctx.settings.laborEfficiencyPermille) / 1000);
}

export function prepFeasible(date: LocalDate, ctx: PlanContext): boolean {
  const previous = addDays(date, -1);
  if (!isOpenDay(previous, ctx.calendar) || !isOpenDay(date, ctx.calendar)) {
    return false;
  }
  const previousWeekday = weekday(previous);
  return ctx.shifts
    .filter((shift) => shift.weekday === previousWeekday)
    .some(
      (shift) =>
        shift.startMinute < ctx.settings.prepWindowEndMinute && shift.endMinute > ctx.settings.prepWindowStartMinute,
    );
}

export type ProductionReason = 'DAY_CLOSED' | 'OUT_OF_SEASON' | 'PREP_NOT_POSSIBLE' | 'INACTIVE' | null;

export function isProducedOn(
  product: ProductPlanDef,
  date: LocalDate,
  ctx: PlanContext,
): { produced: boolean; reason: ProductionReason } {
  if (!product.isActive) {
    return { produced: false, reason: 'INACTIVE' };
  }
  if (!isOpenDay(date, ctx.calendar)) {
    return { produced: false, reason: 'DAY_CLOSED' };
  }
  if (!isInSeason(date, product.seasonFrom, product.seasonTo)) {
    return { produced: false, reason: 'OUT_OF_SEASON' };
  }
  if (product.prepDayBefore && !prepFeasible(date, ctx)) {
    return { produced: false, reason: 'PREP_NOT_POSSIBLE' };
  }
  return { produced: true, reason: null };
}
