import { maxAge } from '../../domain/calendar.ts';
import type { FeedSource } from '../ports/feeds.ts';
import type { Clock } from '../ports/runtime.ts';

export type FeedCheck =
  | {
      readonly key: string;
      readonly ok: true;
      readonly description: string;
      readonly roundId: bigint;
      readonly answer: bigint;
      readonly age: bigint;
      readonly stale: boolean;
    }
  | { readonly key: string; readonly ok: false; readonly error: string };

export const createCheckFeeds =
  (deps: { readonly feeds: ReadonlyMap<string, FeedSource>; readonly clock: Clock }) => async (): Promise<FeedCheck[]> => {
    const now = await deps.clock.now();
    return Promise.all(
      [...deps.feeds].map(async ([key, source]): Promise<FeedCheck> => {
        try {
          const [round, description] = await Promise.all([source.latestRound(), source.description()]);
          const age = now - round.updatedAt;
          return { key, ok: true, description, roundId: round.id, answer: round.answer, age, stale: age > maxAge(now) };
        } catch (error) {
          return { key, ok: false, error: error instanceof Error ? (error.message.split('\n')[0] ?? '') : String(error) };
        }
      }),
    );
  };
