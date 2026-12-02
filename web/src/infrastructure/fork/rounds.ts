import type { LegRound } from '../../domain/nav';
import { priceToWad } from '../../domain/nav';
import type { Address, Seconds } from '../../domain/types';
import { feedAbi } from './abi';
import { BATCH_SIZE, type ForkClient } from './client';

export type RoundWalk = { rounds: readonly LegRound[]; truncated: boolean };
export type WalkOptions = { client: ForkClient; feed: Address; from: Seconds; blockNumber: bigint; cap?: number; batch?: number };

export const ROUND_CAP = 2000;
const PHASE_SHIFT = 64n;
const ROUND_MASK = (1n << PHASE_SHIFT) - 1n;

type Round = { id: bigint; answer: bigint; updatedAt: Seconds };

export async function walkRounds({ client, feed, from, blockNumber, cap = ROUND_CAP, batch = BATCH_SIZE }: WalkOptions): Promise<RoundWalk> {
  const read = { address: feed, abi: feedAbi, blockNumber } as const;
  const [decimals, latest] = await Promise.all([
    client.readContract({ ...read, functionName: 'decimals' }),
    client.readContract({ ...read, functionName: 'latestRoundData' }),
  ]);
  const newestFirst: Round[] = [{ id: latest[0], answer: latest[1], updatedAt: Number(latest[3]) }];
  let oldest = newestFirst[0] as Round;
  let truncated = false;
  while (!truncated && oldest.updatedAt >= from) {
    const room = Math.min(batch, cap - newestFirst.length, Number((oldest.id & ROUND_MASK) - 1n));
    if (room <= 0) {
      truncated = true;
      continue;
    }
    const ids = Array.from({ length: room }, (_, i) => oldest.id - 1n - BigInt(i));
    const answers = await Promise.all(
      ids.map((id) => client.readContract({ ...read, functionName: 'getRoundData', args: [id] }).then((r) => ({ id, answer: r[1], updatedAt: Number(r[3]) }), () => null)),
    );
    for (const round of answers) {
      if (round === null) {
        truncated = true;
        break;
      }
      newestFirst.push(round);
      oldest = round;
      if (round.updatedAt < from) break;
    }
  }
  const rounds = newestFirst.filter((r) => r.answer > 0n).reverse();
  return { rounds: rounds.map((r) => ({ t: r.updatedAt, priceWad: priceToWad(r.answer, decimals) })), truncated };
}
