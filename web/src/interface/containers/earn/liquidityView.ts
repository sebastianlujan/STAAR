import type { PoolSnapshot } from '../../../application/ports/pool';
import { parseAmount } from '../../../domain/amount';
import { isInRange, rangeAround } from '../../../domain/liquidity';
import type { RangeOption } from '../../ui/organisms/earn/LiquidityForm/LiquidityForm';

export const RANGES: readonly (RangeOption & { width: number | null })[] = [
  { value: 'narrow', label: 'Narrow (10 ticks of spacing)', width: 10 },
  { value: 'wide', label: 'Wide (100 ticks of spacing)', width: 100 },
  { value: 'full', label: 'Full range', width: null },
];

export type LiquidityDraft = { range: string; amounts: readonly [string, string]; positionId: string };

export function addOrderOf(pool: Pick<PoolSnapshot, 'tick' | 'tickSpacing' | 'currencies'>, draft: LiquidityDraft) {
  const width = RANGES.find(({ value }) => value === draft.range)?.width ?? 10;
  const bounds = rangeAround(pool.tick, pool.tickSpacing, width);
  const [amount0Max, amount1Max] = [parseAmount(draft.amounts[0], pool.currencies[0].decimals), parseAmount(draft.amounts[1], pool.currencies[1].decimals)];
  return { bounds, amount0Max, amount1Max, valid: amount0Max !== null && amount1Max !== null && (amount0Max > 0n || amount1Max > 0n) };
}

export function rangeNoteOf(tick: number, { tickLower, tickUpper }: { tickLower: number; tickUpper: number }) {
  const inRange = isInRange(tick, tickLower, tickUpper);
  return { inRange, text: inRange ? 'In range: rent reaches your liquidity' : 'Out of range: earns nothing until the price returns' };
}

export const positionIdOf = (text: string): bigint | null => (/^\d+$/.test(text.trim()) ? BigInt(text.trim()) : null);
