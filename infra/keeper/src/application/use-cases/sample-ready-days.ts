import { gridTime, readyDays } from '../../domain/calendar.ts';
import type { Address } from '../../domain/duties.ts';
import { findHint } from '../../domain/hints.ts';
import type { FeedSource } from '../ports/feeds.ts';
import type { RiskOracle } from '../ports/protocol.ts';
import type { Clock, Logger } from '../ports/runtime.ts';

export type SampleReadyDaysDeps = {
  readonly oracle: RiskOracle;
  readonly feedSource: (feed: Address) => FeedSource;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly maxDays: number;
};

const hintFor = async (source: FeedSource, time: bigint, previous: bigint): Promise<bigint> =>
  findHint((id) => source.round(id), time, previous === 0n ? await source.firstRound() : previous);

export const createSampleReadyDays = (deps: SampleReadyDaysDeps) => async (): Promise<bigint[]> => {
  const first = await deps.oracle.nextDay();
  if (first === null) return [];
  // Days advance locally, so a dry run that never moves the onchain cursor still plans every ready day
  const days = readyDays(first, await deps.clock.now()).slice(0, deps.maxDays);
  const feeds = await deps.oracle.hintFeeds();
  const sources = feeds.map(deps.feedSource);
  let previous = await deps.oracle.lastRounds(feeds);
  for (const day of days) {
    const time = gridTime(day);
    const hints = await Promise.all(sources.map((source, i) => hintFor(source, time, previous[i] ?? 0n)));
    await deps.oracle.sample(hints);
    deps.logger.info('sampled', { day, marketHint: hints[0] ?? 0n });
    previous = hints.map((hint, i) => (hint === 0n ? (previous[i] ?? 0n) : hint));
  }
  return days;
};
