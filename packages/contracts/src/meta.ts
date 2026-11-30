export interface MetaSettingsDto {
  openingMinute: number;
  closingMinute: number;
  planCutoffMinute: number;
  orderReminderMinute: number;
  orderDeadlineMinute: number;
  prepWindowStartMinute: number;
  prepWindowEndMinute: number;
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
}

export interface MetaDto {
  tenant: {
    slug: string;
    name: string;
    address: string;
    contactPhone: string;
  };
  now: {
    date: string;
    minute: number;
    /** End of today's last baker shift (minutes); the closing time when no shift is planned today. */
    bakerShiftEndMinute: number;
  };
  demoMode: boolean;
  settings: MetaSettingsDto;
  slots: { id: string; startMinute: number; endMinute: number }[];
  waves: { id: string; code: string; name: string; readyMinute: number }[];
}

export interface DayInfoDto {
  date: string;
  isOpen: boolean;
  reason: 'WEEKDAY' | 'HOLIDAY' | 'EXCEPTION' | null;
  note: string | null;
  holidayName: string | null;
}
