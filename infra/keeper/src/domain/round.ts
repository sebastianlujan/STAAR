export type Round = {
  readonly id: bigint;
  readonly answer: bigint;
  readonly updatedAt: bigint;
};

export type ReadRound = (id: bigint) => Promise<Round | null>;

const PHASE_SHIFT = 64n;
const AGGREGATOR_ROUND_MASK = (1n << PHASE_SHIFT) - 1n;

export const phaseOf = (id: bigint): bigint => id >> PHASE_SHIFT;

export const aggregatorRoundOf = (id: bigint): bigint => id & AGGREGATOR_ROUND_MASK;

export const firstRoundOfPhase = (phase: bigint): bigint => (phase << PHASE_SHIFT) | 1n;

export const firstRoundOfNextPhase = (id: bigint): bigint => firstRoundOfPhase(phaseOf(id) + 1n);

export const FIRST_ROUND = firstRoundOfPhase(1n);
