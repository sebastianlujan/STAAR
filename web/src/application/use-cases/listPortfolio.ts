import type { Address, BasketRef, TokenRef } from '../../domain/types';
import type { Position } from '../ports/pool';
import type { Ports } from '../ports/ports';

export type Holding = { basket: Address; symbol: string; balance: bigint; value: { amount: bigint; token: TokenRef } | null };
export type PositionGroup = { basket: Address; symbol: string; tick: number; positions: readonly Position[] };
export type Portfolio = { holdings: readonly Holding[]; positions: readonly PositionGroup[] };

type Reads = Pick<Ports, 'marketData' | 'trade' | 'pool'>;

const orNull = <T>(read: Promise<T>): Promise<T | null> => read.catch(() => null);

// value is the pool's spot price for the whole balance, not what a sell would fill at
async function holdingOf({ trade }: Reads, basket: BasketRef, owner: Address): Promise<Holding | null> {
  const balance = await orNull(trade.balanceOf(basket.address, owner));
  if (balance === null || balance === 0n) return null;
  const quote = await orNull(trade.quote({ basket: basket.address, side: 'sell', amountIn: balance }));
  return { basket: basket.address, symbol: basket.symbol, balance, value: quote && { amount: quote.spotAmountOut, token: quote.tokenOut } };
}

async function positionsOf({ pool }: Reads, basket: BasketRef, tokenIds: readonly bigint[]): Promise<PositionGroup | null> {
  if (tokenIds.length === 0) return null;
  const [positions, snapshot] = await Promise.all([orNull(pool.readPositions(basket.address, tokenIds)), orNull(pool.readPool(basket.address))]);
  if (positions === null || positions.length === 0 || snapshot === null) return null;
  return { basket: basket.address, symbol: basket.symbol, tick: snapshot.tick, positions };
}

const present = <T>(items: readonly (T | null)[]): T[] => items.filter((item): item is T => item !== null);

export async function listPortfolio(ports: Reads, owner: Address, tokenIds: readonly bigint[]): Promise<Portfolio> {
  const baskets = await ports.marketData.listBaskets();
  const [holdings, positions] = await Promise.all([
    Promise.all(baskets.map((basket) => holdingOf(ports, basket, owner))),
    Promise.all(baskets.map((basket) => positionsOf(ports, basket, tokenIds))),
  ]);
  return { holdings: present(holdings), positions: present(positions) };
}
