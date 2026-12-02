import { chunk } from '../../domain/chunk.ts';
import { DAY } from '../../domain/calendar.ts';
import { lastRoundInPhase } from '../../domain/hints.ts';
import { aggregatorRoundOf, firstRoundOfNextPhase, firstRoundOfPhase, phaseOf, type Round } from '../../domain/round.ts';
import type { FeedSource, MirrorPair } from '../ports/feeds.ts';
import type { Clock, Logger } from '../ports/runtime.ts';

export type MirrorFeedsDeps = {
  readonly pairs: readonly MirrorPair[];
  readonly clock: Clock;
  readonly logger: Logger;
  readonly seedDays: bigint;
  readonly batchSize: number;
};

export type MirrorResult = { readonly name: string; readonly copied: number };

const previousRound = async (source: FeedSource, id: bigint): Promise<Round | null> => {
  if (aggregatorRoundOf(id) > 1n) return source.round(id - 1n);
  if (phaseOf(id) <= 1n) return null;
  const first = await source.round(firstRoundOfPhase(phaseOf(id) - 1n));
  if (first === null) return null;
  return source.round(await lastRoundInPhase((round) => source.round(round), first.id));
};

const nextRound = async (source: FeedSource, id: bigint): Promise<Round | null> =>
  (await source.round(id + 1n)) ?? (await source.round(firstRoundOfNextPhase(id)));

const backfill = async (source: FeedSource, latest: Round, cutoff: bigint): Promise<Round[]> => {
  const rounds: Round[] = [];
  for (let round: Round | null = latest; round !== null && round.updatedAt >= cutoff; ) {
    rounds.push(round);
    round = await previousRound(source, round.id);
  }
  return rounds.reverse();
};

const roundsAfter = async (source: FeedSource, after: bigint, latest: bigint): Promise<Round[]> => {
  const rounds: Round[] = [];
  for (let round = await nextRound(source, after); round !== null && round.id <= latest; ) {
    rounds.push(round);
    round = round.id === latest ? null : await nextRound(source, round.id);
  }
  return rounds;
};

export const createMirrorFeeds = (deps: MirrorFeedsDeps) => {
  const pendingRounds = async ({ source, mirror }: MirrorPair, latest: Round): Promise<Round[]> => {
    const mirrored = await mirror.latestId();
    if (mirrored >= latest.id) return [];
    if (mirrored !== 0n) return roundsAfter(source, mirrored, latest.id);
    return backfill(source, latest, (await deps.clock.now()) - deps.seedDays * DAY);
  };

  const mirrorPair = async (pair: MirrorPair): Promise<MirrorResult> => {
    const latest = await pair.source.latestRound();
    const rounds = await pendingRounds(pair, latest);
    const reachedLatest = rounds.length === 0 || rounds.at(-1)?.id === latest.id;
    if (!reachedLatest) deps.logger.warn('source feed has a gap, mirrored up to it', { feed: pair.name });
    for (const batch of chunk(rounds, deps.batchSize)) await pair.mirror.setRounds(batch);
    deps.logger.info('mirrored', { feed: pair.name, rounds: rounds.length, latest: rounds.at(-1)?.id ?? null });
    return { name: pair.name, copied: rounds.length };
  };

  return async (): Promise<MirrorResult[]> => {
    const results: MirrorResult[] = [];
    for (const pair of deps.pairs) results.push(await mirrorPair(pair));
    return results;
  };
};
