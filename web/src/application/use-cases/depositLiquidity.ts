import type { Ports } from '../ports/ports';
import type { WalletPort, TxState } from '../ports/wallet';
import type { Address, Hex } from '../../domain/types';
import { SLIPPAGE_BPS } from '../../domain/amount';
import { liquidityForAmounts, rangeAround } from '../../domain/liquidity';
import { splitDepositBudget } from '../../domain/liquidityDeposit';
import { minOutOf } from '../../domain/pool';
import { quoteSwap } from './quoteSwap';
import { receivedIn } from './receiptAmounts';

export type DepositIdentity = { chainId: number; owner: Address; basket: Address; budget: bigint };
export type DepositCheckpoint = DepositIdentity & {
  version: 1;
  phase: 'purchasing' | 'purchase-failed' | 'purchase-confirmed' | 'purchased' | 'minting' | 'mint-failed';
  quoteToken: Address;
  purchase: bigint;
  remaining: bigint;
  beforeShares: bigint;
  minimumShares: bigint;
  acquiredShares: bigint | null;
  swapHash: Hex | null;
  pendingHash: Hex | null;
};
export type DepositOutcome =
  | { kind: 'complete'; hash: Hex }
  | { kind: 'blocked' | 'partial' | 'pending'; message: string; checkpoint: DepositCheckpoint | null };
export type DepositProgress = { stage: 'purchase' | 'deposit' | 'refresh'; transaction?: TxState };
export type DepositDependencies = {
  ports: Pick<Ports, 'pool' | 'trade' | 'risk' | 'seat'>;
  wallet: WalletPort;
  persist: (checkpoint: DepositCheckpoint | null) => void;
  onProgress?: (progress: DepositProgress) => void;
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const sameDeposit = (a: DepositIdentity, b: DepositIdentity) => a.chainId === b.chainId && same(a.owner, b.owner) && same(a.basket, b.basket) && a.budget === b.budget;

// A confirmed purchase is a durable checkpoint. Retrying this operation never repeats it.
export async function depositLiquidity(deps: DepositDependencies, identity: DepositIdentity, saved: DepositCheckpoint | null = null): Promise<DepositOutcome> {
  const { ports, wallet, onProgress } = deps;
  let checkpoint = saved;
  const save = (next: DepositCheckpoint | null) => { deps.persist(next); checkpoint = next; };
  const connected = () => {
    const state = wallet.state();
    return state.kind === 'connected' && state.onForkChain && same(state.address, identity.owner);
  };
  const stop = (message: string, pending = false): DepositOutcome => ({ kind: pending ? 'pending' : checkpoint === null ? 'blocked' : 'partial', message, checkpoint });
  if (saved !== null && !sameDeposit(saved, identity)) return stop('This unfinished deposit belongs to a different account, network, basket or amount.');
  if (!connected()) return stop('Reconnect the account and network that started this deposit.');
  if (!wallet.receipt) return stop('This connection cannot verify transaction receipts. No deposit will be sent.');
  const split = splitDepositBudget(identity.budget);
  if (split === null) return stop('Enter a larger deposit amount.');

  try {
    if (checkpoint?.phase === 'purchasing' || checkpoint?.phase === 'purchase-failed') {
      const receipt = checkpoint.pendingHash === null ? null : await wallet.receipt(checkpoint.pendingHash);
      if (receipt?.status === 'confirmed' && receivedIn(receipt, identity.basket, identity.owner) >= checkpoint.minimumShares) {
        save({ ...checkpoint, phase: 'purchase-confirmed', swapHash: checkpoint.pendingHash, pendingHash: null });
      } else if (checkpoint.phase === 'purchase-failed' && (checkpoint.pendingHash === null || receipt !== null)) {
        if (receipt?.status === 'confirmed' && (receivedIn(receipt, identity.basket, identity.owner) !== 0n || receivedIn(receipt, checkpoint.quoteToken, identity.owner) !== 0n)) return stop('The failed purchase receipt contains unexpected asset movements. No additional purchase was sent.');
        // A terminal attempt with a reverted swap or approval-only receipt spent no
        // deposit budget. An unresolved request never reaches this branch.
        save(null);
      } else return stop('The purchase may have been submitted. Its receipt is unresolved; no additional purchase will be sent.', true);
    }
    if (checkpoint?.phase === 'minting' || checkpoint?.phase === 'mint-failed') {
      if (checkpoint.pendingHash === null) {
        if (checkpoint.phase === 'minting') return stop('A wallet request may still be unresolved. No second deposit will be sent.', true);
        save({ ...checkpoint, phase: 'purchased' });
      } else {
        const receipt = await wallet.receipt(checkpoint.pendingHash);
        if (receipt === null) return stop('The deposit receipt is still unavailable. No second deposit will be sent.', true);
        let tokenId: bigint | null;
        try { tokenId = await ports.pool.mintedPosition(checkpoint.pendingHash); }
        catch { return stop('The deposit receipt is still unavailable. No second deposit will be sent.', true); }
        if (tokenId !== null) {
          const hash = checkpoint.pendingHash;
          save(null);
          return { kind: 'complete', hash };
        }
        if (checkpoint.phase === 'minting' && receipt.status === 'confirmed') return stop('An approval is confirmed, but the liquidity request is unresolved. No second deposit will be sent.', true);
        // A finished attempt without a minted NFT can safely resume after its receipts resolve.
        save({ ...checkpoint, phase: 'purchased', pendingHash: null });
      }
    }

    if (checkpoint === null) {
      const pool = await ports.pool.readPool(identity.basket);
      if (!same(pool.currencies[0].address, identity.basket)) return stop('This pool does not support a USDG-funded deposit.');
      const quoteToken = pool.currencies[1].address;
      const [cash, shares, quote] = await Promise.all([
        ports.trade.balanceOf(quoteToken, identity.owner),
        ports.trade.balanceOf(identity.basket, identity.owner),
        quoteSwap(ports, { basket: identity.basket, side: 'buy', amountIn: split.purchase }),
      ]);
      if (cash === null || shares === null) return stop('Available balances could not be read. Try again.');
      if (cash < identity.budget) return stop('The deposit exceeds your available USDG balance.');
      if (quote.status !== 'ok' || quote.quote.amountOut <= 0n) return stop(quote.status === 'blocked' && quote.reason === 'frozen' ? 'A USDG-funded deposit needs a share purchase. Swaps are currently paused.' : 'The share purchase cannot be quoted at this size.');
      if (quote.quote.amountIn !== split.purchase || !same(quote.quote.tokenIn.address, quoteToken) || !same(quote.quote.tokenOut.address, identity.basket)) return stop('The purchase quote does not match this deposit. No purchase was sent.');
      if (!connected()) return stop('The connected account changed. No purchase was sent.');
      const minimumShares = minOutOf(quote.quote.amountOut, SLIPPAGE_BPS);
      if (minimumShares <= 0n) return stop('Enter a larger deposit amount.');
      save({ ...identity, version: 1, phase: 'purchasing', quoteToken, purchase: split.purchase, remaining: split.liquidity, beforeShares: shares, minimumShares, acquiredShares: null, swapHash: null, pendingHash: null });
      const purchased = await ports.trade.swap({ basket: identity.basket, side: 'buy', amountIn: split.purchase }, minimumShares, (transaction) => {
        if (transaction.kind === 'pending' && checkpoint !== null) save({ ...checkpoint, pendingHash: transaction.hash });
        onProgress?.({ stage: 'purchase', transaction });
      });
      if (purchased.kind !== 'sent') {
        if ((checkpoint as DepositCheckpoint | null)?.pendingHash === null) save(null);
        else save({ ...checkpoint!, phase: 'purchase-failed' });
        return stop('The share purchase did not complete. No liquidity has been added.', checkpoint !== null);
      }
      save({ ...checkpoint!, phase: 'purchase-confirmed', swapHash: purchased.hash, pendingHash: null });
    }

    if (!connected()) return stop('Shares were purchased. Reconnect the original account to finish this deposit.');
    onProgress?.({ stage: 'refresh' });
    const [pool, shares, cash] = await Promise.all([
      ports.pool.readPool(identity.basket),
      ports.trade.balanceOf(identity.basket, identity.owner),
      ports.trade.balanceOf(checkpoint!.quoteToken, identity.owner),
    ]);
    if (!same(pool.currencies[0].address, identity.basket) || !same(pool.currencies[1].address, checkpoint!.quoteToken)) return stop('The pool currencies changed. Your purchased assets remain in your wallet.');
    if (shares === null || cash === null) return stop('The purchase is confirmed, but current balances are unavailable. Retry to finish without buying again.');
    if (checkpoint!.phase === 'purchase-confirmed') {
      const receipt = checkpoint!.swapHash === null ? null : await wallet.receipt(checkpoint!.swapHash);
      if (receipt === null) return stop('The purchase receipt is unavailable. Retry checks that receipt without buying again.', true);
      const acquiredShares = receivedIn(receipt, identity.basket, identity.owner);
      const cashSpent = -receivedIn(receipt, checkpoint!.quoteToken, identity.owner);
      if (receipt.status !== 'confirmed' || acquiredShares < checkpoint!.minimumShares || cashSpent < 0n || cashSpent > checkpoint!.purchase) return stop('The purchase receipt does not match this deposit. No liquidity transaction was sent.');
      save({ ...checkpoint!, phase: 'purchased', acquiredShares });
    }
    const acquired = checkpoint!.acquiredShares;
    if (acquired === null || acquired <= 0n || shares < acquired || cash < checkpoint!.remaining) return stop('The remaining assets are not available. The confirmed purchase will not be repeated.');
    if (checkpoint!.purchase + checkpoint!.remaining > identity.budget) return stop('The saved deposit exceeds its original budget.');
    const bounds = rangeAround(pool.tick, pool.tickSpacing, null);
    if (liquidityForAmounts(pool.sqrtPriceX96, bounds.tickLower, bounds.tickUpper, acquired, checkpoint!.remaining) === 0n) return stop('The amounts are too small to create a position. Purchased assets remain in your wallet.');
    if (!connected()) return stop('The account changed. No liquidity transaction was sent.');
    save({ ...checkpoint!, phase: 'minting', pendingHash: null });
    const deposited = await ports.pool.addLiquidity({ basket: identity.basket, ...bounds, amount0Max: acquired, amount1Max: checkpoint!.remaining }, (transaction) => {
      if ((transaction.kind === 'pending' || transaction.kind === 'confirmed') && checkpoint !== null) save({ ...checkpoint, pendingHash: transaction.hash });
      onProgress?.({ stage: 'deposit', transaction });
    });
    if (deposited.kind === 'sent') {
      save(null);
      return { kind: 'complete', hash: deposited.hash };
    }
    save({ ...checkpoint!, phase: 'mint-failed' });
    return stop('Shares are in your wallet, but liquidity was not added. Retry finishes the deposit without another purchase.', checkpoint?.pendingHash !== null);
  } catch {
    return stop(checkpoint === null ? 'The deposit could not be prepared. No purchase was started.' : 'The operation stopped before completion. Keep this deposit open or return later to check its saved stage.', checkpoint?.phase === 'purchasing' || checkpoint?.phase === 'minting');
  }
}
