import { firstRoundOfNextPhase, FIRST_ROUND, type ReadRound } from './round.ts';

type Exists = (id: bigint) => Promise<boolean>;

// Rounds are contiguous inside a phase: gallop, then bisect
const lastContiguous = async (exists: Exists, from: bigint): Promise<bigint> => {
  let last = from;
  let step = 1n;
  while (await exists(last + step)) {
    last += step;
    step <<= 1n;
  }
  while (step > 1n) {
    step >>= 1n;
    if (await exists(last + step)) last += step;
  }
  return last;
};

export const lastRoundInPhase = (read: ReadRound, from: bigint): Promise<bigint> =>
  lastContiguous(async (id) => (await read(id)) !== null, from);

/** Port of RoundHints.find: the largest round with 0 < updatedAt <= time, or 0 when the feed has none. */
export const findHint = async (read: ReadRound, time: bigint, start: bigint = FIRST_ROUND): Promise<bigint> => {
  const atOrBefore: Exists = async (id) => {
    const round = await read(id);
    return round !== null && round.updatedAt !== 0n && round.updatedAt <= time;
  };
  if (!(await atOrBefore(start))) return 0n;
  let hint = start;
  while (true) {
    hint = await lastContiguous(atOrBefore, hint);
    const next = firstRoundOfNextPhase(hint);
    if (!(await atOrBefore(next))) return hint;
    hint = next;
  }
};
