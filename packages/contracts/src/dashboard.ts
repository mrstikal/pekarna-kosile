import type { DayInfoDto } from './meta';

export interface DashboardSlotDto {
  slotId: string;
  startMinute: number;
  endMinute: number;
  reservationCount: number;
  pickedUpCount: number;
  pieces: number;
}

export interface DashboardTodayDto {
  day: DayInfoDto;
  slots: DashboardSlotDto[];
  noShowCount: number;
}

export interface DashboardOvenUsageDto {
  waveId: string;
  waveName: string;
  usedMinutes: number;
  availableMinutes: number;
}

export interface DashboardTomorrowDto {
  date: string;
  cycleClosed: boolean;
  closeInstant: string;
  ovenUsage: DashboardOvenUsageDto[];
  laborUsedPermille: number;
  warningCount: number;
}

export interface DashboardOrderDto {
  id: string;
  deliveryDate: string;
  status: string;
  totalHalers: number;
  deadlineInstant: string;
  minutesToDeadline: number;
}

export interface DashboardLowStockDto {
  ingredientId: string;
  code: string;
  name: string;
  stock: number;
  safetyStock: number;
}

export interface DashboardPricingTopDto {
  productId: string;
  name: string;
  marginPermille: number;
  recommendedPriceHalers: number;
}

export interface DashboardPricingDto {
  belowTargetCount: number;
  top: DashboardPricingTopDto[];
}

export interface DashboardAlertsDto {
  standingOrderConflicts: number;
  pendingLinkRequests: number;
  draftOrdersPastReminder: number;
}

export interface DashboardChannelWeekDto {
  weekStart: string;
  online: number;
  phone: number;
  standing: number;
}

export interface DashboardDto {
  today: DashboardTodayDto;
  tomorrow: DashboardTomorrowDto;
  order: DashboardOrderDto | null;
  lowStock: DashboardLowStockDto[];
  pricing: DashboardPricingDto;
  alerts: DashboardAlertsDto;
  channels: DashboardChannelWeekDto[];
}
