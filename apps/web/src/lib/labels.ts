import { formatDateShortCs, parseMinute, pluralCs } from '@bakery/domain';

export const STATUS_LABELS: Record<string, string> = {
  CONFIRMED: 'Potvrzeno',
  READY: 'Připraveno',
  PICKED_UP: 'Vydáno',
  NO_SHOW: 'Nevyzvednuto',
  CANCELLED: 'Zrušeno',
};

export const STATUS_TONES: Record<string, 'neutral' | 'ok' | 'warn' | 'bad' | 'info'> = {
  CONFIRMED: 'info',
  READY: 'ok',
  PICKED_UP: 'ok',
  NO_SHOW: 'bad',
  CANCELLED: 'neutral',
};

export const EVENT_LABELS: Record<string, string> = {
  CREATED: 'Vytvořeno',
  UPDATED: 'Upraveno',
};

export const CHANNEL_LABELS: Record<string, string> = {
  PHONE: 'Telefon',
  ONLINE: 'Online',
  STANDING: 'Stálá',
};

export const CATEGORY_LABELS: Record<string, string> = {
  BREAD: 'Chléb a bagety',
  ROLLS: 'Běžné pečivo',
  SWEET: 'Sladké pečivo',
  SEASONAL: 'Sezónní',
};

export const CLOSED_REASON_LABELS: Record<string, string> = {
  WEEKDAY: 'Zavřeno',
  HOLIDAY: 'Svátek',
  EXCEPTION: 'Výjimka',
};

export const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  RECEIPT: 'Příjem',
  CONSUMPTION: 'Spotřeba',
  ADJUSTMENT: 'Inventura',
  WRITE_OFF: 'Odpis',
};

export const ORDER_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Návrh',
  SENT: 'Odesláno',
  RECEIVED: 'Přijato',
};

export const ORDER_STATUS_TONES: Record<string, 'neutral' | 'ok' | 'warn' | 'bad' | 'info'> = {
  DRAFT: 'neutral',
  SENT: 'info',
  RECEIVED: 'ok',
};

const REASON_TEXT: Record<string, string> = {
  PREP_NOT_POSSIBLE:
    'Tento výrobek připravujeme den předem, na zvolený den ho nabídnout nemůžeme.',
  OUT_OF_SEASON: 'Mimo sezónu',
  DAY_CLOSED: 'V tento den máme zavřeno',
  INACTIVE: 'Není v nabídce',
  BEYOND_HORIZON: 'Tak daleko dopředu zatím nerezervujeme',
};

export function unavailableReasonText(reason: string | null): string {
  if (!reason) {
    return 'Vyprodáno';
  }
  return REASON_TEXT[reason] ?? 'Nedostupné';
}

export function dayLabel(date: string, today: string, tomorrow: string): string {
  if (date === today) {
    return `Dnes – ${formatDateShortCs(date)}`;
  }
  if (date === tomorrow) {
    return `Zítra – ${formatDateShortCs(date)}`;
  }
  return formatDateShortCs(date);
}

export function slotLabel(startMinute: number, endMinute: number): string {
  return `${formatMinuteValue(startMinute)}–${formatMinuteValue(endMinute)}`;
}

function formatMinuteValue(minute: number): string {
  return `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`;
}

export function quantityText(count: number): string {
  return `${count} ${pluralCs(count, 'kus', 'kusy', 'kusů')}`;
}

export const SLOT_PATTERN = /^(\d{1,2}):(\d{2})–(\d{1,2}):(\d{2})$/;

export function parseSlotLabel(label: string): { start: number; end: number } | null {
  const match = SLOT_PATTERN.exec(label);
  if (!match) {
    return null;
  }
  return {
    start: parseMinute(`${match[1]}:${match[2]}`),
    end: parseMinute(`${match[3]}:${match[4]}`),
  };
}

/** Employee roles as the owner assigns them (gender-neutral). */
export const EMPLOYEE_ROLE_LABELS: Record<'STAFF' | 'BAKER', string> = {
  STAFF: 'Prodavač(ka)',
  BAKER: 'Pekař(ka)',
};
