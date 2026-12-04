// A percentage removes principal; collecting fees passes zero liquidity instead.
export function withdrawalLiquidity(held: bigint, percent: number): bigint | null {
  if (held <= 0n || !Number.isInteger(percent) || percent <= 0 || percent > 100) return null;
  const amount = held * BigInt(percent) / 100n;
  return amount > 0n ? amount : null;
}
