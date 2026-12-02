const BPS = 10_000n;
const THIN_IMPACT_BPS = 100n;

export const impactBps = (amountOut: bigint, spotAmountOut: bigint): bigint =>
  spotAmountOut === 0n || amountOut >= spotAmountOut ? 0n : ((spotAmountOut - amountOut) * BPS) / spotAmountOut;

export const isThinLiquidity = (amountOut: bigint, spotAmountOut: bigint): boolean => spotAmountOut === 0n || impactBps(amountOut, spotAmountOut) > THIN_IMPACT_BPS;
