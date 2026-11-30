import { z } from 'zod';
import { readJson } from '../seed-files';

const pair = z.tuple([z.number(), z.number()]);
const intPair = z.tuple([z.number().int(), z.number().int()]);
const leadDay = z.tuple([z.number().int().min(0), z.number()]);
const categorySchema = z.enum(['BREAD', 'ROLLS', 'SWEET', 'SEASONAL']);

export const SimulationParamsSchema = z.object({
  randomSeed: z.number().int().positive(),
  historyDays: z.number().int().min(1),
  futureDays: z.number().int().min(0),
  retailCustomers: z.number().int().min(0),
  onlineAccountShare: z.number().min(0).max(1),
  retailReservationsPerDay: z.record(z.string(), z.number().int().min(0)),
  slotWeights: z.array(z.number()).min(1),
  linesPerReservation: z.array(z.tuple([z.number().int().min(1).max(3), z.number()])).min(1),
  quantityRanges: z.record(categorySchema, intPair),
  breadTwoPiecesShare: z.number().min(0).max(1),
  productWeights: z.record(z.string(), z.number()),
  leadDays: z.array(leadDay).min(1),
  seasonalLeadDays: z.array(leadDay).min(1),
  specialDays: z.array(
    z.object({
      monthDay: z.string(),
      productCode: z.string(),
      extraReservations: z.number().int().min(0),
    }),
  ),
  cancelShare: z.number().min(0).max(1),
  noShowShare: z.number().min(0).max(1),
  b2bNoShowShare: z.number().min(0).max(1),
  walkinDemandFactor: z.number(),
  walkinNoise: z.number().min(0),
  walkinNoiseClip: pair,
  onlineShareStart: z.number().min(0).max(1),
  onlineShareEnd: z.number().min(0).max(1),
  stories: z.object({
    butterPriceChangeDaysAgo: z.number().int().min(0),
    tomorrowMorningBreadProduct: z.string(),
    tomorrowMorningBreadLeft: z.number().int().min(0),
    lowStockIngredient: z.string(),
    lowStockBelowSafety: z.number().int().min(0),
    noShowCustomerEmail: z.string(),
    noShowCount: z.number().int().min(0),
    pendingLinkRequest: z.object({
      email: z.string(),
      name: z.string(),
      phoneOfExistingCustomerIndex: z.number().int().min(0),
    }),
  }),
});

export type SimulationParams = z.infer<typeof SimulationParamsSchema>;

export function loadSimulationParams(): SimulationParams {
  return SimulationParamsSchema.parse(readJson<unknown>('simulation.json'));
}
