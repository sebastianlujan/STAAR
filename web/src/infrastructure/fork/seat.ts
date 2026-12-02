import type { SeatPort, SeatSnapshot } from '../../application/ports/seat';
import type { Address, Notch } from '../../domain/types';
import type { SeatFeature } from '../../application/ports/seat';
import type { WalletPort } from '../../application/ports/wallet';
import { poolManagerAbi, seatAbi, tokenAbi } from './abi';
import { lower, type ForkClient } from './client';
import { encodeBid, encodeClaimFees, encodeDrip, encodeSetOperator, encodeSettle, encodeWithdrawRefund } from './encode/starr';
import { erc20Approve } from './encode/uniswap';
import type { PoolKeys } from './poolKey';
import type { ForkStorage } from './storage';
import type { BlockTicker } from './blockTicker';
import { guarded, signerOf } from './sendPlan';
import { watchOnBlock } from './watch';

export type SeatDeps = { client: ForkClient; seat: Address; poolManager: Address; wallet: WalletPort; keys: PoolKeys; storage: ForkStorage; ticker: BlockTicker };

const WRITES: readonly SeatFeature[] = ['bid', 'settle', 'claim', 'payOutRent'];

const NOTCHES = Array.from({ length: 12 }, (_, i) => i as Notch);
const ZERO = /^0x0{40}$/;

export function createForkSeat({ client, seat, poolManager, wallet, keys, storage, ticker }: SeatDeps): SeatPort {
  async function readSeat(basket: Address): Promise<SeatSnapshot> {
    const { number: blockNumber, timestamp } = await client.getBlock({ blockTag: 'latest' });
    const read = { address: seat, abi: seatAbi, blockNumber } as const;
    const [manager, auction, term, minRent, auctionSeconds, termSeconds, rent, lvrRent] = await Promise.all([
      client.readContract({ ...read, functionName: 'manager', args: [basket] }),
      client.readContract({ ...read, functionName: 'auction', args: [basket] }),
      client.readContract({ ...read, functionName: 'term', args: [basket] }),
      Promise.all(NOTCHES.map((notch) => client.readContract({ ...read, functionName: 'minRent', args: [notch] }))),
      client.readContract({ ...read, functionName: 'AUCTION_DURATION' }),
      client.readContract({ ...read, functionName: 'TERM_DURATION' }),
      storage.readRent(basket, blockNumber),
      // a fork built before the LVR floor has no such view, so the page falls back to minRent
      client.readContract({ ...read, functionName: 'lvrRent', args: [basket] }).catch(() => null),
    ]);
    return {
      basket,
      block: blockNumber,
      now: Number(timestamp),
      manager: ZERO.test(manager) ? null : lower(manager),
      auction: auction.end === 0 ? null : { bidder: lower(auction.bidder), end: auction.end, amount: auction.amount },
      term: term.end === 0 ? null : { manager: lower(term.manager), end: term.end },
      rent,
      minRent,
      lvrRent,
      durations: { auction: auctionSeconds, term: termSeconds },
    };
  }

  return {
    capability: (feature) => (!WRITES.includes(feature) ? (feature === 'keeperRewards' ? 'unavailable' : 'preview') : signerOf(wallet) === null ? 'preview' : 'live'),
    readSeat,
    watchSeat: (basket) => watchOnBlock(ticker, () => readSeat(basket)),
    async readAccount(basket, owner) {
      const { number: blockNumber } = await client.getBlock({ blockTag: 'latest' });
      const { key } = await keys(basket, blockNumber);
      const claim = (currency: Address) => client.readContract({ address: poolManager, abi: poolManagerAbi, functionName: 'balanceOf', args: [owner, BigInt(currency)], blockNumber });
      const [refund, first, second, operatorSet] = await Promise.all([
        client.readContract({ address: seat, abi: seatAbi, functionName: 'refunds', args: [owner], blockNumber }),
        claim(key.currency0),
        claim(key.currency1),
        client.readContract({ address: poolManager, abi: poolManagerAbi, functionName: 'isOperator', args: [owner, seat], blockNumber }),
      ]);
      return { refund, claims: [first, second], operatorSet };
    },
    // the seat pulls USDG with transferFrom, so approve it directly, not through Permit2
    bid: (basket, amount, onState) =>
      guarded(wallet, async (user) => {
        const { number: blockNumber } = await client.getBlock({ blockTag: 'latest' });
        const { key } = await keys(basket, blockNumber);
        const allowed = await client.readContract({ address: key.currency1, abi: tokenAbi, functionName: 'allowance', args: [user, seat], blockNumber });
        return [...(allowed < amount ? [erc20Approve(key.currency1, seat, amount)] : []), encodeBid(seat, basket, amount)];
      }, onState),
    settle: (basket, onState) => guarded(wallet, async () => [encodeSettle(seat, basket)], onState),
    payOutRent: (basket, onState) => guarded(wallet, async () => [encodeDrip(seat, basket)], onState),
    claimFees: (currency, amount, onState) =>
      guarded(wallet, async (user) => {
        const operator = await client.readContract({ address: poolManager, abi: poolManagerAbi, functionName: 'isOperator', args: [user, seat] });
        return [...(operator ? [] : [encodeSetOperator(poolManager, seat)]), encodeClaimFees(seat, currency, amount)];
      }, onState),
    withdrawRefund: (onState) => guarded(wallet, async () => [encodeWithdrawRefund(seat)], onState),
  };
}
