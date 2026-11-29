import type { CalendarConfig } from './calendar';

export type ResourceKind = 'MIXER' | 'OVEN' | 'FRYER' | 'LABOR' | 'OTHER';

export interface ResourceDef {
  id: string;
  code: string;
  name: string;
  kind: ResourceKind;
  capacityUnits: number;
  cycleMinutes: number;
  efficiencyPermille: number;
  sortOrder: number;
}

export interface BakeProgramDef {
  id: string;
  code: string;
  name: string;
  resourceId: string;
  cycleMinutes: number;
  sortOrder: number;
}

export interface WaveDef {
  id: string;
  code: string;
  name: string;
  startMinute: number;
  ovenStartMinute: number;
  readyMinute: number;
  sortOrder: number;
}

export interface SlotDef {
  id: string;
  startMinute: number;
  endMinute: number;
  sortOrder: number;
}

export interface ShiftDef {
  weekday: number;
  startMinute: number;
  endMinute: number;
  bakers: number;
}

export interface ProductPlanDef {
  id: string;
  code: string;
  name: string;
  category: 'BREAD' | 'ROLLS' | 'SWEET' | 'SEASONAL';
  programId: string;
  piecesPerUnit: number;
  laborSeconds: number;
  prepLaborSeconds: number;
  prepDayBefore: boolean;
  isBasic: boolean;
  fillUpAllowed: boolean;
  onlineReservable: boolean;
  isActive: boolean;
  seasonFrom: string | null;
  seasonTo: string | null;
  sortOrder: number;
  waveIds: string[];
}

export interface OperationsSettings {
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

export interface PlanContext {
  products: ProductPlanDef[];
  programs: BakeProgramDef[];
  resources: ResourceDef[];
  waves: WaveDef[];
  shifts: ShiftDef[];
  settings: OperationsSettings;
  calendar: CalendarConfig;
}
