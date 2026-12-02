import type { FeedMirror, FeedSource } from '../src/application/ports/feeds.ts';
import type { AuctionState, RiskOracle, SeatAuction } from '../src/application/ports/protocol.ts';
import type { Clock, LogFields, Logger } from '../src/application/ports/runtime.ts';
import { gridTime, nextWeekday } from '../src/domain/calendar.ts';
import { ZERO_ADDRESS, type Address } from '../src/domain/duties.ts';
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

export type FakeOracle = RiskOracle & { samples: bigint[][]; lastDay: bigint };

// advances = false behaves like a dry run: nothing onchain moves
export const fakeOracle = (opts: {
  readonly feeds: readonly Address[];
  readonly lastRounds: readonly bigint[];
  readonly next: bigint | null;
  readonly now: bigint;
  readonly advances?: boolean;
}): FakeOracle => {
  let next = opts.next;
  const oracle: FakeOracle = {
    samples: [],
    lastDay: 0n,
    nextDay: async () => (next !== null && gridTime(next) <= opts.now ? next : null),
    hintFeeds: async () => [...opts.feeds],
    lastRounds: async () => [...opts.lastRounds],
    sample: async (hints) => {
      oracle.samples.push([...hints]);
      if (opts.advances !== false && next !== null) next = nextWeekday(next);
    },
  };
  return oracle;
};

export type FakeSeat = SeatAuction & { calls: string[] };

// One singleton seat auction: auctions by basket, and the baskets whose settle reverts
export const fakeSeat = (
  auctions: ReadonlyMap<Address, AuctionState> = new Map(),
  failing: readonly Address[] = [],
): FakeSeat => {
  const fake: FakeSeat = {
    calls: [],
    auction: async (basket) => auctions.get(basket) ?? { bidder: ZERO_ADDRESS, end: 0n },
    settle: async (basket) => {
      if (failing.includes(basket)) throw new Error('settle reverted');
      fake.calls.push(`settle ${basket}`);
    },
    drip: async (basket) => {
      fake.calls.push(`drip ${basket}`);
    },
  };
  return fake;
};
