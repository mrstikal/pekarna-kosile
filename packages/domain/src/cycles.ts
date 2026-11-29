import { addDays, BusinessMoment, LocalDate } from './time';
import type { OperationsSettings } from './types';

export function cycleDeliveryDateFor(productionDate: LocalDate, prepDayBefore: boolean): LocalDate {
  return prepDayBefore ? addDays(productionDate, -1) : productionDate;
}

export function cycleCloseMoment(deliveryDate: LocalDate, settings: OperationsSettings): BusinessMoment {
  return { date: addDays(deliveryDate, -1), minute: settings.planCutoffMinute };
}

export function isMomentReached(now: BusinessMoment, target: BusinessMoment): boolean {
  if (now.date === target.date) {
    return now.minute >= target.minute;
  }
  return now.date > target.date;
}

export function orderDeadlineMoment(deliveryDate: LocalDate, settings: OperationsSettings): BusinessMoment {
  return { date: addDays(deliveryDate, -1), minute: settings.orderDeadlineMinute };
}

export function orderReminderMoment(deliveryDate: LocalDate, settings: OperationsSettings): BusinessMoment {
  return { date: addDays(deliveryDate, -1), minute: settings.orderReminderMinute };
}
