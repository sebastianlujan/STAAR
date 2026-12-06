import { liquidityForAmounts, rangeAround, sqrtRatioAtTick } from './liquidity';
import { spotOutOf } from './pool';

const Q96 = 1n << 96n;
type DepositPool = { sqrtPriceX96: bigint; tick: number; tickSpacing: number };
type LiquidityPosition = { tickLower: number; tickUpper: number; liquidity: bigint };

export function splitDepositBudget(amount: bigint): { purchase: bigint; liquidity: bigint } | null {
  if (amount < 2n) return null;
  const purchase = amount / 2n;
  return { purchase, liquidity: amount - purchase };
}

// Principal in the two currencies, excluding fees and rent. Round down as the pool does on exit.
export function positionAmounts(sqrtPriceX96: bigint, position: LiquidityPosition): readonly [bigint, bigint] {
  const a = sqrtRatioAtTick(position.tickLower);
  const b = sqrtRatioAtTick(position.tickUpper);
  const price = sqrtPriceX96 < a ? a : sqrtPriceX96 > b ? b : sqrtPriceX96;
  if (a >= b || position.liquidity <= 0n) return [0n, 0n];
  return [position.liquidity * (b - price) * Q96 / (price * b), position.liquidity * (price - a) / Q96];
}

export function principalInQuote(pool: Pick<DepositPool, 'sqrtPriceX96'>, position: LiquidityPosition): bigint {
  const [shares, quote] = positionAmounts(pool.sqrtPriceX96, position);
  return spotOutOf(shares, pool.sqrtPriceX96, true) + quote;
}

export function depositEstimate(pool: DepositPool, budget: bigint, purchasedShares: bigint) {
  const split = splitDepositBudget(budget);
  if (split === null || purchasedShares <= 0n) return null;
  const bounds = rangeAround(pool.tick, pool.tickSpacing, null);
  const liquidity = liquidityForAmounts(pool.sqrtPriceX96, bounds.tickLower, bounds.tickUpper, purchasedShares, split.liquidity);
  if (liquidity === 0n) return null;
  const position = { ...bounds, liquidity };
  const [amount0, amount1] = positionAmounts(pool.sqrtPriceX96, position);
  return { ...split, ...bounds, liquidity, amount0, amount1, principal: principalInQuote(pool, position), cashUsed: split.purchase + amount1 };
}

export function withdrawalPlan(pool: DepositPool, positions: readonly (LiquidityPosition & { tokenId: bigint })[], amount: bigint) {
  const principal = positions.reduce((sum, position) => sum + principalInQuote(pool, position), 0n);
  if (amount <= 0n || amount > principal) return null;
  let remaining = amount;
  const items = [] as Array<LiquidityPosition & { tokenId: bigint; beforeLiquidity: bigint; amount0: bigint; amount1: bigint; principal: bigint }>;
  for (const position of positions.toSorted((a, b) => a.tokenId < b.tokenId ? -1 : a.tokenId > b.tokenId ? 1 : 0)) {
    if (remaining <= 0n) break;
    const value = principalInQuote(pool, position);
    if (value === 0n) continue;
    const liquidity = remaining >= value ? position.liquidity : position.liquidity * remaining / value;
    if (liquidity === 0n) continue;
    const selected = { ...position, liquidity };
    const [amount0, amount1] = positionAmounts(pool.sqrtPriceX96, selected);
    const removed = principalInQuote(pool, selected);
    items.push({ ...selected, beforeLiquidity: position.liquidity, amount0, amount1, principal: removed });
    remaining -= removed;
  }
  if (items.length === 0) return null;
  return {
    items, principal,
    removed: items.reduce((sum, item) => sum + item.principal, 0n),
    amount0: items.reduce((sum, item) => sum + item.amount0, 0n),
    amount1: items.reduce((sum, item) => sum + item.amount1, 0n),
  };
}
