import type { Address, BasketRef, TokenRef } from '../../domain/types';
import type { Position } from '../ports/pool';
import type { Ports } from '../ports/ports';
import { principalInQuote } from '../../domain/liquidityDeposit';

export type Holding = { basket: Address; symbol: string; balance: bigint; value: { amount: bigint; token: TokenRef } | null };
export type PositionGroup = { basket: Address; symbol: string; tick: number; positions: readonly Position[]; principal?: Collectable };
export type Collectable = { token: TokenRef; amount: bigint };
export type OwedLeg = Collectable & { basket: Address; symbol: string };
export type Portfolio = {
  holdings: readonly Holding[];
  cash?: readonly Collectable[];
  escrow?: readonly Collectable[];
  positions: readonly PositionGroup[];
  owed: readonly OwedLeg[];
  refund: Collectable | null;
  feeClaims: readonly Collectable[];
};

type Reads = Pick<Ports, 'marketData' | 'trade' | 'pool' | 'seat'>;
type SeatBook = { refund: Collectable | null; feeClaims: readonly Collectable[] };

const orNull = <T>(read: Promise<T>): Promise<T | null> => read.catch(() => null);

// value is the pool's spot price for the whole balance, not what a sell would fill at
async function holdingOf({ trade }: Reads, basket: BasketRef, owner: Address): Promise<Holding | null> {
  const balance = await orNull(trade.balanceOf(basket.address, owner));
  if (balance === null || balance === 0n) return null;
  const quote = await orNull(trade.quote({ basket: basket.address, side: 'sell', amountIn: balance }));
  return { basket: basket.address, symbol: basket.symbol, balance, value: quote && { amount: quote.spotAmountOut, token: quote.tokenOut } };
}

async function positionsOf({ pool }: Reads, basket: BasketRef, tokenIds: readonly bigint[], owner: Address): Promise<PositionGroup | null> {
  if (tokenIds.length === 0) return null;
  const [positions, snapshot] = await Promise.all([orNull(pool.readPositions(basket.address, tokenIds, owner)), orNull(pool.readPool(basket.address))]);
  if (positions === null || positions.length === 0 || snapshot === null) return null;
  return { basket: basket.address, symbol: basket.symbol, tick: snapshot.tick, positions, principal: { token: snapshot.currencies[1], amount: positions.reduce((sum, position) => sum + principalInQuote(snapshot, position), 0n) } };
}

async function owedOf({ trade }: Reads, basket: BasketRef, owner: Address): Promise<OwedLeg[]> {
  const amounts = await Promise.all(basket.legs.map(({ token }) => orNull(trade.owedOf(basket.address, token.address, owner))));
  return basket.legs.flatMap(({ token }, i) => (amounts[i] ? [{ basket: basket.address, symbol: basket.symbol, token, amount: amounts[i] }] : []));
}

// the refund and the ERC-6909 claims are per account, not per basket; the basket only names the pool currencies
async function seatOf({ seat, pool }: Reads, basket: BasketRef, owner: Address): Promise<SeatBook | null> {
  const [account, snapshot] = await Promise.all([orNull(seat.readAccount(basket.address, owner)), orNull(pool.readPool(basket.address))]);
  if (account === null || snapshot === null) return null;
  const [first, second] = snapshot.currencies;
  return {
    refund: account.refund > 0n ? { token: second, amount: account.refund } : null,
    feeClaims: [{ token: first, amount: account.claims[0] }, { token: second, amount: account.claims[1] }].filter(({ amount }) => amount > 0n),
  };
}

const present = <T>(items: readonly (T | null)[]): T[] => items.filter((item): item is T => item !== null);


// Quote cash is one wallet balance shared by markets. An unsettled high bid is
// escrow, not spending or income, and belongs only to its current bidder.
async function accountFundsOf(ports: Reads, baskets: readonly BasketRef[], owner: Address) {
  const snapshots = await Promise.all(baskets.map((basket) => orNull(ports.pool.readPool(basket.address))));
  const quotes = [...new Map(snapshots.flatMap((snapshot) => snapshot ? [snapshot.currencies[1]] : []).map((token) => [token.address.toLowerCase(), token])).values()];
  const cash = present(await Promise.all(quotes.map(async (token) => {
    const amount = await orNull(ports.trade.balanceOf(token.address, owner));
    return amount === null ? null : { token, amount };
  })));
  const escrow = present(await Promise.all(baskets.map(async (basket, index) => {
    const snapshot = snapshots[index];
    if (!snapshot) return null;
    const seat = await orNull(ports.seat.readSeat(basket.address));
    const bid = seat?.auction;
    return bid && bid.bidder.toLowerCase() === owner.toLowerCase() && bid.amount > 0n ? { token: snapshot.currencies[1], amount: bid.amount } : null;
  })));
  return { cash, escrow };
}

export async function listPortfolio(ports: Reads, owner: Address, tokenIds: readonly bigint[]): Promise<Portfolio> {
  const baskets = await ports.marketData.listBaskets();
  const [holdings, positions, owed, books, funds] = await Promise.all([
    Promise.all(baskets.map((basket) => holdingOf(ports, basket, owner))),
    Promise.all(baskets.map((basket) => positionsOf(ports, basket, tokenIds, owner))),
    Promise.all(baskets.map((basket) => owedOf(ports, basket, owner))),
    Promise.all(baskets.map((basket) => seatOf(ports, basket, owner))),
    accountFundsOf(ports, baskets, owner),
  ]);
  const seats = present(books);
  // the same currency read through two baskets is the same balance, so keep it once
  const feeClaims = [...new Map(seats.flatMap((book) => book.feeClaims).map((claim) => [claim.token.address.toLowerCase(), claim])).values()];
  return { ...funds, holdings: present(holdings), positions: present(positions), owed: owed.flat(), refund: seats.find((book) => book.refund)?.refund ?? null, feeClaims };
}
