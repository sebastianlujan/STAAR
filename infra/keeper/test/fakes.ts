import type { FeedSource } from '../src/application/ports/feeds.ts';
import type { Address } from '../src/domain/duties.ts';
import { FIRST_ROUND, firstRoundOfPhase, type Round } from '../src/domain/round.ts';

export const id = (phase: bigint, round: bigint): bigint => firstRoundOfPhase(phase) - 1n + round;

export const round = (phase: bigint, aggregatorRound: bigint, updatedAt: bigint, answer = 100_00000000n): Round => ({
  id: id(phase, aggregatorRound),
  answer,
  updatedAt,
});

export const address = (n: number): Address => `0x${n.toString(16).padStart(40, '0')}`;

export type FakeFeed = FeedSource & { reads: number; rounds: Map<bigint, Round> };

export const fakeFeed = (rounds: readonly Round[], first: bigint = FIRST_ROUND): FakeFeed => {
  const byId = new Map(rounds.map((r) => [r.id, r]));
  const feed: FakeFeed = {
    reads: 0,
    rounds: byId,
    description: async () => 'FAKE / USD',
    latestRound: async () => {
      const latest = [...byId.values()].at(-1);
      if (latest === undefined) throw new Error('no rounds');
      return latest;
    },
    round: async (roundId) => {
      feed.reads += 1;
      return byId.get(roundId) ?? null;
    },
    firstRound: async () => first,
  };
  return feed;
};
