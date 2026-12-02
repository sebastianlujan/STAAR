import type { FeedMirror, FeedSource } from '../src/application/ports/feeds.ts';
import type { Clock, LogFields, Logger } from '../src/application/ports/runtime.ts';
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

export type FakeMirror = FeedMirror & { written: Round[][] };

export const fakeMirror = (latest = 0n): FakeMirror => {
  const mirror: FakeMirror = {
    address: address(0xee),
    written: [],
    latestId: async () => mirror.written.flat().at(-1)?.id ?? latest,
    setRounds: async (rounds) => {
      mirror.written.push([...rounds]);
    },
  };
  return mirror;
};

export const fixedClock = (now: bigint): Clock => ({ now: async () => now });

export type Line = { level: 'info' | 'warn'; message: string; fields: LogFields };

export const memoryLogger = (): Logger & { lines: Line[] } => {
  const lines: Line[] = [];
  return {
    lines,
    info: (message, fields = {}) => lines.push({ level: 'info', message, fields }),
    warn: (message, fields = {}) => lines.push({ level: 'warn', message, fields }),
  };
};
