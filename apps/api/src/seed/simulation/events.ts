import type { PlanContext, ProductPlanDef, SlotDef } from '@bakery/domain';
import {
  addDays,
  isOpenDay,
  isProducedOn,
  toBusinessMoment,
  toInstant,
  weekday,
} from '@bakery/domain';
import { intBetween, mulberry32, normal, weightedPick } from './prng';
import type { SimulationParams } from './params';
import type { RetailCustomer } from './retail-customers';

export interface EventCustomer {
  customerId: string;
  userId: string | null;
  email: string | null;
}

export interface ReservationEventPayload {
  seq: number;
  customer: EventCustomer;
  date: string;
  slotId: string;
  slotStartMinute: number;
  channel: 'ONLINE' | 'PHONE';
  lines: { productId: string; quantity: number }[];
}

export interface CancelEventPayload {
  seq: number;
  customer: EventCustomer;
  date: string;
  slotStartMinute: number;
}

export type DemoEvent =
  | { at: Date; order: number; kind: 'materialize'; date: string }
  | { at: Date; order: number; kind: 'receive'; date: string }
  | { at: Date; order: number; kind: 'closure'; date: string }
  | { at: Date; order: number; kind: 'cycles'; date: string }
  | { at: Date; order: number; kind: 'send'; date: string }
  | { at: Date; order: number; kind: 'reservation'; payload: ReservationEventPayload }
  | { at: Date; order: number; kind: 'cancel'; payload: CancelEventPayload };

export interface WalkinDemand {
  date: string;
  productId: string;
  demand: number;
}

export interface EventBuildResult {
  events: DemoEvent[];
  walkinDemand: WalkinDemand[];
}

export interface EventData {
  ctx: PlanContext;
  slots: SlotDef[];
  defaults: Map<string, Map<number, number>>;
}

function eligibleProducts(
  data: EventData,
  date: string,
  slotStartMinute: number,
): ProductPlanDef[] {
  return data.ctx.products.filter((product) => {
    if (!isProducedOn(product, date, data.ctx).produced) {
      return false;
    }
    return data.ctx.waves.some(
      (wave) => product.waveIds.includes(wave.id) && wave.readyMinute <= slotStartMinute,
    );
  });
}

function demandFactor(random: () => number, params: SimulationParams): number {
  const noise = Math.max(
    params.walkinNoiseClip[0],
    Math.min(params.walkinNoiseClip[1], 1 + params.walkinNoise * normal(random)),
  );
  return params.walkinDemandFactor * noise;
}

function onlineShare(random: () => number, params: SimulationParams, date: string, start: string, today: string): number {
  const span = Math.max(1, Math.round((new Date(today).getTime() - new Date(start).getTime()) / 86400000));
  const offset = Math.min(
    span,
    Math.max(0, Math.round((new Date(date).getTime() - new Date(start).getTime()) / 86400000)),
  );
  void random;
  return params.onlineShareStart + (params.onlineShareEnd - params.onlineShareStart) * (offset / span);
}

export function buildEvents(input: {
  params: SimulationParams;
  random: () => number;
  data: EventData;
  retail: RetailCustomer[];
  start: string;
  today: string;
  now: Date;
}): EventBuildResult {
  const { params, random, data, start, today, now } = input;
  const events: DemoEvent[] = [];
  const walkinDemand: WalkinDemand[] = [];

  const customers = input.retail.map((customer) => ({
    value: {
      customerId: customer.customerId,
      userId: customer.userId,
      email: customer.email,
    } as EventCustomer,
    weight:
      customer.email === 'zakaznik@kosile.example' || customer.email === 'zakaznik2@kosile.example'
        ? 5
        : 1,
  }));
  const businessNow = toBusinessMoment(now);

  const specialByMonthDay = new Map(
    params.specialDays.map((day) => [day.monthDay, { productCode: day.productCode, extra: day.extraReservations }]),
  );
  const productByCode = new Map(data.ctx.products.map((product) => [product.code, product]));

  for (let date = addDays(start, -1); date <= today; date = addDays(date, 1)) {
    events.push({ at: toInstant(date, 5), order: 0, kind: 'materialize', date });
    if (date >= start) {
      events.push({ at: toInstant(date, 210), order: 1, kind: 'receive', date });
    }
    const open = isOpenDay(date, data.ctx.calendar);
    const nowMinute = businessNow.minute;
    if (date >= start && open && (date < businessNow.date || (date === businessNow.date && nowMinute >= 900))) {
      events.push({ at: toInstant(date, 900), order: 2, kind: 'closure', date });
      for (const product of data.ctx.products) {
        if (!isProducedOn(product, date, data.ctx).produced) {
          continue;
        }
        const defaults = data.defaults.get(product.id)?.get(weekday(date)) ?? 0;
        const demand = Math.round(defaults * demandFactor(random, params));
        walkinDemand.push({ date, productId: product.id, demand });
      }
    }
    events.push({ at: toInstant(date, 960), order: 3, kind: 'cycles', date });
    events.push({ at: toInstant(date, 1050), order: 4, kind: 'send', date });
  }

  let seq = 0;
  for (let date = start; date <= addDays(today, params.futureDays); date = addDays(date, 1)) {
    if (!isOpenDay(date, data.ctx.calendar)) {
      continue;
    }
    const baseCount = params.retailReservationsPerDay[String(weekday(date))] ?? 0;
    const special = specialByMonthDay.get(date.slice(5));
    const requests: { forcedProduct?: ProductPlanDef; quantityGuess?: number }[] = [];
    for (let index = 0; index < baseCount; index += 1) {
      requests.push({});
    }
    if (special) {
      const forced = productByCode.get(special.productCode);
      if (forced) {
        for (let index = 0; index < special.extra; index += 1) {
          requests.push({ forcedProduct: forced });
        }
      }
    }

    for (const request of requests) {
      const slotIndex = weightedPick(
        random,
        params.slotWeights.map((weight, index) => ({ value: index, weight })),
      );
      const slot = data.slots[slotIndex] ?? data.slots[0];
      if (!slot) {
        continue;
      }
      const eligible = eligibleProducts(data, date, slot.startMinute);
      if (eligible.length === 0) {
        continue;
      }
      const customer = weightedPick(random, customers);
      const lineCount = weightedPick(
        random,
        params.linesPerReservation.map(([count, weight]) => ({ value: count, weight })),
      );
      const distinct: ProductPlanDef[] = [];
      if (request.forcedProduct) {
        distinct.push(request.forcedProduct);
      }
      while (distinct.length < lineCount) {
        const candidates = eligible.filter((product) => !distinct.includes(product));
        if (candidates.length === 0) {
          break;
        }
        const chosen = weightedPick(
          random,
          candidates.map((product) => ({
            value: product,
            weight: params.productWeights[product.code] ?? 1,
          })),
        );
        distinct.push(chosen);
      }
      if (distinct.length === 0) {
        continue;
      }
      const lines = distinct.map((product) => {
        const range = params.quantityRanges[product.category];
        let quantity = intBetween(random, range[0], range[1]);
        if (product.category === 'BREAD') {
          quantity = random() < params.breadTwoPiecesShare ? 2 : 1;
        }
        return { productId: product.id, quantity };
      });
      const seasonalFirst = distinct[0].category === 'SEASONAL';
      const lead = weightedPick(
        random,
        (seasonalFirst ? params.seasonalLeadDays : params.leadDays).map(([days, weight]) => ({
          value: days,
          weight,
        })),
      );
      const createDate = addDays(date, -lead);
      const minuteMin = 420;
      const minuteMax =
        lead === 0
          ? Math.max(minuteMin + 1, Math.min(1199, slot.startMinute - 60))
          : 1200;
      const createMinute = intBetween(random, minuteMin, minuteMax - 1);
      const at = toInstant(createDate, createMinute);
      if (at.getTime() < toInstant(addDays(start, -7), 0).getTime()) {
        continue;
      }
      const online =
        customer.userId !== null &&
        random() < onlineShare(random, params, createDate, start, today);
      const channel: 'ONLINE' | 'PHONE' = online ? 'ONLINE' : 'PHONE';
      const phoneMinute = Math.min(899, Math.max(420, createMinute));
      const reservationAt =
        channel === 'ONLINE' ? at : toInstant(createDate, phoneMinute);
      const payload: ReservationEventPayload = {
        seq: seq + 1,
        customer,
        date,
        slotId: slot.id,
        slotStartMinute: slot.startMinute,
        channel,
        lines,
      };
      seq += 1;
      events.push({ at: reservationAt, order: 5, kind: 'reservation', payload });

      if (random() < params.cancelShare) {
        const slotStart = toInstant(date, slot.startMinute);
        const earliest = reservationAt.getTime() + 60000;
        if (earliest < slotStart.getTime()) {
          const when = new Date(
            earliest + Math.floor(random() * (slotStart.getTime() - earliest)),
          );
          events.push({
            at: when,
            order: 6,
            kind: 'cancel',
            payload: { seq: payload.seq, customer, date, slotStartMinute: slot.startMinute },
          });
        }
      }
    }
  }

  events.sort((a, b) => {
    const byTime = a.at.getTime() - b.at.getTime();
    if (byTime !== 0) {
      return byTime;
    }
    return a.order - b.order;
  });
  return { events, walkinDemand };
}

export function walkinFor(
  walkin: WalkinDemand[],
  date: string,
  productId: string,
): number {
  return walkin.find((item) => item.date === date && item.productId === productId)?.demand ?? 0;
}

export function demoDecision(randomSeed: number, number: number): () => number {
  return mulberry32(randomSeed ^ number);
}
