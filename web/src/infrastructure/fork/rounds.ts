import type { LegRound } from '../../domain/nav';
import { priceToWad } from '../../domain/nav';
import type { Address, Seconds } from '../../domain/types';
import { feedAbi } from './abi';
import { BATCH_SIZE, type ForkClient } from './client';

export type RoundWalk = { rounds: readonly LegRound[]; truncated: boolean };
export type WalkOptions = {
  client: ForkClient;
  feed: Address;
  from: Seconds;
  blockNumber: bigint;
  cache: RoundCache;
  signal?: AbortSignal;
  onProgress?: (walk: RoundWalk) => void;
  cap?: number;
  batch?: number;
  lanes?: number;
  stride?: number;
};

type Round = { id: bigint; answer: bigint; updatedAt: Seconds };
type FeedEntry = { decimals?: Promise<number>; byId: Map<bigint, Promise<Round | null>> };
export type RoundCache = Map<Address, FeedEntry>;

export const ROUND_CAP = 2000;
const LANES = 4;
const PROBE = 8;
const PHASE_SHIFT = 64n;
const ROUND_MASK = (1n << PHASE_SHIFT) - 1n;

export const createRoundCache = (): RoundCache => new Map();

// ids on the stride grid stay the same for every range, so a later walk finds them cached
function idsBelow(id: bigint, count: number, stride: number): bigint[] {
  const step = BigInt(stride);
  const ids: bigint[] = [];
  for (let next = id - 1n - ((id - 1n) % step); ids.length < count && (next & ROUND_MASK) >= 1n; next -= step) ids.push(next);
  return ids;
}

export async function walkRounds({ client, feed, from, blockNumber, cache, signal, onProgress, cap = ROUND_CAP, batch = BATCH_SIZE, lanes = LANES, stride = 1 }: WalkOptions): Promise<RoundWalk> {
  const entry = cache.get(feed) ?? { byId: new Map<bigint, Promise<Round | null>>() };
  cache.set(feed, entry);
  const read = { address: feed, abi: feedAbi, blockNumber } as const;

  entry.decimals ??= client.readContract({ ...read, functionName: 'decimals' }).catch((error: unknown) => {
    entry.decimals = undefined;
    throw error;
  });
  const [decimals, latest] = await Promise.all([entry.decimals, client.readContract({ ...read, functionName: 'latestRoundData' })]);

  function fetchRound(id: bigint): Promise<Round | null> {
    const cached = entry.byId.get(id);
    if (cached !== undefined) return cached;
    const pending = client.readContract({ ...read, functionName: 'getRoundData', args: [id] }).then(
      (r): Round | null => ({ id, answer: r[1], updatedAt: Number(r[3]) }),
      () => {
        entry.byId.delete(id);
        return null;
      },
    );
    entry.byId.set(id, pending);
    return pending;
  }

  const newestFirst: Round[] = [{ id: latest[0], answer: latest[1], updatedAt: Number(latest[3]) }];
  let oldest = newestFirst[0] as Round;
  let truncated = false;
  const result = (): RoundWalk => ({
    rounds: newestFirst.filter((r) => r.answer > 0n).reverse().map((r) => ({ t: r.updatedAt, priceWad: priceToWad(r.answer, decimals) })),
    truncated,
  });

  // cold rounds cost the node a fetch each, so size the next read from the rate seen so far instead of a full batch
  const widthOf = (): number => {
    const span = (newestFirst[0] as Round).updatedAt - oldest.updatedAt;
    const wanted = span <= 0 ? PROBE : Math.ceil(((oldest.updatedAt - from) * (newestFirst.length - 1)) / span) + 1;
    return Math.max(1, Math.min(batch * lanes, wanted));
  };

  while (!truncated && oldest.updatedAt >= from) {
    signal?.throwIfAborted();
    const ids = idsBelow(oldest.id, Math.min(widthOf(), cap - newestFirst.length), stride);
    if (ids.length === 0) {
      truncated = true;
      break;
    }
    for (const round of await Promise.all(ids.map(fetchRound))) {
      if (round === null) {
        truncated = true;
        break;
      }
      newestFirst.push(round);
      oldest = round;
      if (round.updatedAt < from) break;
    }
    onProgress?.(result());
  }
  return result();
}
