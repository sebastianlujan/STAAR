const Q192 = 1n << 192n;

export const spotOutOf = (amountIn: bigint, sqrtPriceX96: bigint, zeroForOne: boolean): bigint =>
  sqrtPriceX96 === 0n ? 0n : zeroForOne ? (amountIn * sqrtPriceX96 * sqrtPriceX96) / Q192 : (amountIn * Q192) / (sqrtPriceX96 * sqrtPriceX96);

export const minOutOf = (quoted: bigint, slippageBps: number): bigint => (quoted * BigInt(10_000 - slippageBps)) / 10_000n;
