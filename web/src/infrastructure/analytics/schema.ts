import { z } from 'zod';

const number = z.number().finite();
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
export const allocationRequestSchema = z.object({
  basket: address.transform((value) => value.toLowerCase()),
  source: z.enum(['demo', 'live']),
  chainId: z.number().int().positive().optional(),
  amount: number.positive().max(1e12),
  cap: number.positive().max(1).optional(),
  snapshotId: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  costs: z.object({ entryUsd: number.nonnegative(), exitUsd: number.nonnegative(), migrationUsd: number.nonnegative() }).strict().optional(),
}).strict().refine((value) => value.source !== 'live' || value.chainId !== undefined, 'Live requests require a chain identity');

const point = z.object({
  id: z.string(), weights: z.array(number), expectedReturn: number, netReturn: number.nullable(),
  volatility: number.nonnegative(), beta: number.nullable(), returnToRisk: number.nullable(),
  riskContributions: z.array(number), historicalReturn: number, maxDrawdown: number.nonnegative(),
  dailyCvar95: number, tailCount: z.number().int().positive(),
});
const meta = z.object({
  schemaVersion: z.literal(1), modelVersion: z.string(), snapshotId: z.string().regex(/^[a-f0-9]{64}$/),
  source: z.enum(['demo', 'live']), basket: address, chainId: z.number().nullable(), asOf: z.string(), block: z.string().nullable(),
  assets: z.array(z.object({ token: address, symbol: z.string(), units: number.positive(), feed: z.string() })).min(1).max(32),
  sampleCount: z.number().int().nonnegative(), missingCount: z.number().int().nonnegative(), confidence: z.enum(['limited', 'standard']),
  historyStart: z.string().nullable(), historyEnd: z.string().nullable(),
});
export const allocationSnapshotSchema = z.union([
  z.object({ status: z.enum(['unavailable', 'invalid']), reason: z.string() }),
  meta.extend({ status: z.literal('insufficient'), reason: z.string() }),
  meta.extend({
    status: z.literal('ready'), amount: number.positive(), cap: number.positive().max(1),
    costs: z.object({ entryUsd: number.nonnegative(), exitUsd: number.nonnegative(), migrationUsd: number.nonnegative() }).nullable(),
    frontier: z.array(point).min(1).max(50), current: point, equal: point,
    highlights: z.object({ minimumRisk: z.string(), highestReturn: z.string(), bestReturnToRisk: z.string().nullable(), bestNetReturn: z.string().nullable() }),
    solver: z.object({ method: z.string(), targets: number, failures: number, tolerance: number }),
    benchmark: z.object({ symbol: z.string(), historicalReturn: number, maxDrawdown: number, dailyCvar95: number, tailCount: number }),
  }),
]);
