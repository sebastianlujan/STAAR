export type Address = `0x${string}`;

export const ZERO_ADDRESS: Address = '0x0000000000000000000000000000000000000000';

export type BasketSnapshot = {
  readonly basket: Address;
  readonly bidder: Address;
  readonly auctionEnd: bigint;
};

export type Snapshot = {
  readonly nextDay: bigint | null;
  readonly baskets: readonly BasketSnapshot[];
};

export type Duty =
  | { readonly kind: 'sample'; readonly day: bigint }
  | { readonly kind: 'settle'; readonly basket: Address }
  | { readonly kind: 'drip'; readonly basket: Address };

// settle reverts without a bidder (NoAuction) and before the end (AuctionNotEnded)
export const isSettleDue = (basket: BasketSnapshot, now: bigint): boolean =>
  basket.bidder !== ZERO_ADDRESS && now >= basket.auctionEnd;

// drip pokes the grade and returns early with nothing due instead of reverting, so every tick drips every basket,
// like Keeper.s.sol: that is the only poke the grade gets
export const planDuties = (snapshot: Snapshot, now: bigint): Duty[] => [
  ...(snapshot.nextDay === null ? [] : [{ kind: 'sample', day: snapshot.nextDay } as const]),
  ...snapshot.baskets.filter((b) => isSettleDue(b, now)).map(({ basket }) => ({ kind: 'settle', basket }) as const),
  ...snapshot.baskets.map(({ basket }) => ({ kind: 'drip', basket }) as const),
];
