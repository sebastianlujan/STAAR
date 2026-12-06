// shortcut: full-range virtual reserves, so it overstates concentrated pools, upgrade with tick-level liquidity
export const inRangeValueEstimate = (liquidity: bigint, sqrtPriceX96: bigint): bigint => (2n * liquidity * sqrtPriceX96) >> 96n;
