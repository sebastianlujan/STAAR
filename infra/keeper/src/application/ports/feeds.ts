import type { Address } from '../../domain/duties.ts';
import type { Round } from '../../domain/round.ts';

export interface FeedSource {
  description(): Promise<string>;
  latestRound(): Promise<Round>;
  /** Null when the feed has no such round, as the real proxy reverts. */
  round(id: bigint): Promise<Round | null>;
  /** The earliest round the feed serves, where a hint search without a previous hint starts. */
  firstRound(): Promise<bigint>;
}

export interface FeedMirror {
  readonly address: Address;
  latestId(): Promise<bigint>;
  setRounds(rounds: readonly Round[]): Promise<void>;
}

export type MirrorPair = {
  readonly name: string;
  readonly source: FeedSource;
  readonly mirror: FeedMirror;
};
