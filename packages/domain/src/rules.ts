import { isOpenDay } from './calendar';
import { isProducedOn } from './capacity';
import { addDays, BusinessMoment, LocalDate } from './time';
import type { PlanContext, SlotDef } from './types';

export type Channel = 'ONLINE' | 'PHONE' | 'STANDING';

export interface RuleViolation {
  code: string;
  message: string;
  productId?: string;
}

export function canCustomerCancel(input: {
  status: string;
  isOwnCustomer: boolean;
  lineProductDays: { closed: boolean }[];
}): boolean {
  return (
    input.status === 'CONFIRMED' &&
    input.isOwnCustomer &&
    input.lineProductDays.every((line) => !line.closed)
  );
}

export interface ReservationLineInput {
  productId: string;
  quantity: number;
}

export function checkReservationRequest(input: {
  ctx: PlanContext;
  channel: Channel;
  now: BusinessMoment;
  date: LocalDate;
  slot: SlotDef;
  lines: ReservationLineInput[];
  customer: { linked: boolean; noShowCount: number };
}): { violations: RuleViolation[]; warnings: string[] } {
  const violations: RuleViolation[] = [];
  const warnings: string[] = [];
  const { ctx, channel, now, date, slot, lines } = input;
  const settings = ctx.settings;
  const today = now.date;

  const isEmpty = lines.length === 0 || lines.some((line) => line.quantity < 1);
  if (isEmpty) {
    violations.push({ code: 'EMPTY', message: 'Rezervace musí obsahovat alespoň jednu položku.' });
  }

  const productIds = lines.map((line) => line.productId);
  if (new Set(productIds).size !== productIds.length) {
    violations.push({
      code: 'DUPLICATE_PRODUCT',
      message: 'Každý výrobek může být v rezervaci jen jednou.',
    });
  }

  if (date < today) {
    violations.push({ code: 'DATE_IN_PAST', message: 'Na tento den už rezervovat nelze.' });
  }

  if (channel === 'ONLINE' || channel === 'PHONE') {
    for (const line of lines) {
      const product = ctx.products.find((item) => item.id === line.productId);
      const horizon = product?.category === 'SEASONAL' ? settings.seasonalHorizonDays : settings.horizonDays;
      if (date > addDays(today, horizon)) {
        violations.push({
          code: 'BEYOND_HORIZON',
          message: `Rezervace přijímáme nejvýše ${horizon} dní dopředu.`,
          productId: line.productId,
        });
        break;
      }
    }
  }

  if (!isOpenDay(date, ctx.calendar)) {
    violations.push({ code: 'DAY_CLOSED', message: 'V tento den máme zavřeno.' });
  }

  if (channel === 'ONLINE' && date === today && slot.startMinute - now.minute < settings.sameDayLeadMinutes) {
    violations.push({
      code: 'SLOT_TOO_SOON',
      message: 'Na toto výdejní okno už online rezervovat nelze. Zavolejte nám prosím.',
    });
  }

  if (channel === 'PHONE' && date === today && now.minute >= slot.endMinute) {
    violations.push({ code: 'SLOT_PASSED', message: 'Toto výdejní okno už skončilo.' });
  }

  if (channel === 'STANDING' && date <= today) {
    violations.push({
      code: 'STANDING_TOO_SOON',
      message: 'Stálá objednávka se vytváří nejdříve na zítřek.',
    });
  }

  for (const line of lines) {
    const product = ctx.products.find((item) => item.id === line.productId);
    if (!product) {
      continue;
    }
    const produced = isProducedOn(product, date, ctx);
    if (!produced.produced) {
      if (produced.reason === 'INACTIVE') {
        violations.push({
          code: 'PRODUCT_INACTIVE',
          message: `${product.name} není v tento den k dispozici.`,
          productId: product.id,
        });
      } else if (produced.reason === 'OUT_OF_SEASON') {
        violations.push({
          code: 'OUT_OF_SEASON',
          message: `${product.name} pečeme jen v sezóně.`,
          productId: product.id,
        });
      } else if (produced.reason === 'PREP_NOT_POSSIBLE') {
        violations.push({
          code: 'PREP_NOT_POSSIBLE',
          message: 'Tento výrobek připravujeme den předem, na zvolený den ho nabídnout nemůžeme.',
          productId: product.id,
        });
      }
    }

    if (channel === 'ONLINE' && !product.onlineReservable) {
      violations.push({
        code: 'PRODUCT_NOT_ONLINE',
        message: `${product.name} lze objednat jen telefonicky.`,
        productId: product.id,
      });
    }

    if (channel === 'ONLINE' && line.quantity > settings.onlineMaxLineQty) {
      violations.push({
        code: 'LINE_LIMIT',
        message:
          'Online lze objednat nejvýše ' +
          `${settings.onlineMaxLineQty} ks jednoho výrobku. Větší množství objednejte telefonicky.`,
        productId: product.id,
      });
    }
  }

  if (channel === 'ONLINE') {
    const total = lines.reduce((sum, line) => sum + Math.max(0, line.quantity), 0);
    if (total > settings.onlineMaxTotalQty) {
      violations.push({
        code: 'TOTAL_LIMIT',
        message:
          'Online lze objednat nejvýše ' +
          `${settings.onlineMaxTotalQty} ks celkem. Větší objednávku vyřídíme telefonicky.`,
      });
    }
  }

  if (channel === 'ONLINE') {
    if (!input.customer.linked) {
      violations.push({
        code: 'NOT_LINKED',
        message: 'Váš účet zatím čeká na potvrzení v prodejně.',
      });
    }
    if (input.customer.noShowCount >= settings.noShowBlockThreshold) {
      violations.push({
        code: 'CUSTOMER_BLOCKED',
        message:
          'Kvůli opakovaně nevyzvednutým rezervacím je online rezervace pozastavena. Zavolejte nám prosím.',
      });
    }
  }

  if (channel === 'PHONE' && input.customer.noShowCount >= 1) {
    warnings.push('CUSTOMER_HAS_NO_SHOWS');
  }

  return { violations, warnings };
}
