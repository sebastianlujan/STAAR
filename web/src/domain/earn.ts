import { feeOn } from './fee';

const BPS_SCALE = 10_000n;
const DAYS = 365n;

const aprOf = (dailyIncome: bigint, tvl: bigint): number | null =>
  tvl <= 0n ? null : Number((dailyIncome * DAYS * BPS_SCALE) / tvl) / Number(BPS_SCALE);

export const swapFeeApr = (dailyVolume: bigint, pips: number, tvl: bigint): number | null =>
  aprOf(feeOn(dailyVolume, pips), tvl);

export const rentApr = (rentPerDay: bigint, tvl: bigint): number | null => aprOf(rentPerDay, tvl);

export function blendedApr(unseated: number | null, seated: number | null, seatedShare: number): number | null {
  if (unseated === null || seated === null) return null;
  const share = Math.min(1, Math.max(0, seatedShare));
  return unseated * (1 - share) + seated * share;
}

// shortcut: full-range virtual reserves, so it overstates concentrated pools, upgrade with tick-level liquidity
export const inRangeValueEstimate = (liquidity: bigint, sqrtPriceX96: bigint): bigint => (2n * liquidity * sqrtPriceX96) >> 96n;

// assumption, not a measurement: no volume feed exists yet, so swap-fee income is shown for this turnover
export const ASSUMED_TURNOVER_PER_DAY = 0.5;

export type AprBreakdown = { swap: number | null; rent: number | null };

export function aprBreakdown(seated: boolean, pips: number, rentPerDay: bigint, tvl: bigint): AprBreakdown {
  if (seated) return { swap: 0, rent: rentApr(rentPerDay, tvl) };
  return { swap: swapFeeApr(BigInt(Math.round(Number(tvl) * ASSUMED_TURNOVER_PER_DAY)), pips, tvl), rent: 0 };
}
