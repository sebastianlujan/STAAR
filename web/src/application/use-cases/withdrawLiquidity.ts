import type { DepositDependencies, DepositIdentity } from './depositLiquidity';
import type { Address, Hex } from '../../domain/types';
import { SLIPPAGE_BPS } from '../../domain/amount';
import { withdrawalPlan } from '../../domain/liquidityDeposit';
import { minOutOf } from '../../domain/pool';
import { sameDeposit } from './depositLiquidity';
import { quoteSwap } from './quoteSwap';
import { receivedIn } from './receiptAmounts';

export type WithdrawalItem = { tokenId: bigint; liquidity: bigint; beforeLiquidity: bigint; hash: Hex | null; state: 'idle' | 'pending' | 'done'; amount0: bigint; amount1: bigint };
export type WithdrawalCheckpoint = DepositIdentity & {
  version: 1; phase: 'removing' | 'assets-ready' | 'selling' | 'sell-failed' | 'sale-confirmed';
  quoteToken: Address; items: readonly WithdrawalItem[]; principal: bigint; removed: bigint; saleHash: Hex | null;
};
export type WithdrawalOutcome =
  | { kind: 'complete'; hash: Hex; cashReceived: bigint; principalRemoved: bigint }
  | { kind: 'blocked' | 'partial' | 'pending'; message: string; checkpoint: WithdrawalCheckpoint | null };
export type WithdrawalDependencies = Omit<DepositDependencies, 'persist' | 'onProgress'> & {
  persist: (checkpoint: WithdrawalCheckpoint | null) => void;
  onProgress?: (stage: 'withdraw' | 'convert' | 'refresh', text?: string) => void;
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export async function withdrawLiquidity(deps: WithdrawalDependencies, identity: DepositIdentity, tokenIds: readonly bigint[], saved: WithdrawalCheckpoint | null = null): Promise<WithdrawalOutcome> {
  const { ports, wallet, onProgress } = deps;
  let checkpoint = saved;
  const save = (next: WithdrawalCheckpoint | null) => { deps.persist(next); checkpoint = next; };
  const stop = (message: string, pending = false): WithdrawalOutcome => ({ kind: pending ? 'pending' : checkpoint === null ? 'blocked' : 'partial', message, checkpoint });
  const connected = () => { const state = wallet.state(); return state.kind === 'connected' && state.onForkChain && same(state.address, identity.owner); };
  const updateItem = (index: number, item: WithdrawalItem) => save({ ...checkpoint!, items: checkpoint!.items.map((current, i) => i === index ? item : current) });
  if (saved !== null && !sameDeposit(saved, identity)) return stop('This unfinished withdrawal belongs to a different account, network, basket or amount.');
  if (!connected()) return stop('Reconnect the account and network that started this withdrawal.');
  if (!wallet.receipt) return stop('This connection cannot verify transaction receipts. No withdrawal will be sent.');
  try {
    if (checkpoint === null) {
      const [pool, positions] = await Promise.all([ports.pool.readPool(identity.basket), ports.pool.readPositions(identity.basket, tokenIds, identity.owner)]);
      if (!same(pool.currencies[0].address, identity.basket)) return stop('This pool does not support a USDG withdrawal.');
      const plan = withdrawalPlan(pool, positions, identity.budget);
      if (plan === null) return stop('Enter an amount within your available liquidity.');
      if (plan.amount0 > 0n) {
        const quote = await quoteSwap(ports, { basket: identity.basket, side: 'sell', amountIn: plan.amount0 });
        if (quote.status !== 'ok') return stop('A USDG withdrawal requires selling the received shares. Swaps are unavailable; you can withdraw as assets instead.');
      }
      save({ ...identity, version: 1, phase: 'removing', quoteToken: pool.currencies[1].address, principal: plan.principal, removed: plan.removed, saleHash: null, items: plan.items.map((item) => ({ tokenId: item.tokenId, liquidity: item.liquidity, beforeLiquidity: item.beforeLiquidity, hash: null, state: 'idle', amount0: 0n, amount1: 0n })) });
    }

    if (checkpoint!.phase === 'removing') {
      for (let index = 0; index < checkpoint!.items.length; index++) {
        let item = checkpoint!.items[index]!;
        if (item.state === 'done') continue;
        if (!connected()) return stop('The account changed. Confirmed withdrawals remain saved; no further assets were moved.');
        if (item.state === 'pending' && item.hash === null) return stop('A withdrawal wallet request is unresolved. No duplicate removal will be sent.', true);
        if (item.hash === null) {
          const [held] = await ports.pool.readPositions(identity.basket, [item.tokenId], identity.owner);
          if (held === undefined || held.liquidity !== item.beforeLiquidity) return stop('A selected position changed. Confirmed steps remain saved; no further principal was removed.');
          updateItem(index, { ...item, state: 'pending' });
          onProgress?.('withdraw', `Withdrawing position ${index + 1} of ${checkpoint!.items.length}`);
          const result = await ports.pool.removeLiquidity(item.tokenId, item.liquidity, (state) => {
            if (state.kind === 'pending' || state.kind === 'confirmed') updateItem(index, { ...checkpoint!.items[index]!, hash: state.hash });
          });
          item = checkpoint!.items[index]!;
          if (result.kind === 'sent') { item = { ...item, hash: result.hash }; updateItem(index, item); }
          else if (item.hash === null) {
            updateItem(index, { ...item, state: 'idle' });
            return stop('The withdrawal did not complete. Retry continues only the unfinished positions.');
          }
        }
        const receipt = item.hash === null ? null : await wallet.receipt(item.hash);
        if (receipt === null) return stop('The withdrawal receipt is unavailable. No duplicate removal will be sent.', true);
        if (receipt.status === 'reverted') { updateItem(index, { ...item, state: 'idle', hash: null }); return stop('The withdrawal reverted. Confirmed earlier steps remain saved.'); }
        const amount0 = receivedIn(receipt, identity.basket, identity.owner);
        const amount1 = receivedIn(receipt, checkpoint!.quoteToken, identity.owner);
        if (amount0 < 0n || amount1 < 0n) return stop('The withdrawal receipt does not match the expected assets.');
        const [held] = await ports.pool.readPositions(identity.basket, [item.tokenId], identity.owner);
        if ((held?.liquidity ?? 0n) > item.beforeLiquidity - item.liquidity) return stop('The position decrease is not verified yet. No duplicate removal will be sent.', true);
        updateItem(index, { ...item, state: 'done', amount0, amount1 });
      }
      save({ ...checkpoint!, phase: 'assets-ready' });
    }

    const shares = checkpoint!.items.reduce((sum, item) => sum + item.amount0, 0n);
    const cash = checkpoint!.items.reduce((sum, item) => sum + item.amount1, 0n);
    const complete = (hash: Hex, received: bigint): WithdrawalOutcome => {
      const principalRemoved = checkpoint!.removed;
      save(null);
      return { kind: 'complete', hash, cashReceived: received, principalRemoved };
    };
    if (shares === 0n) return complete(checkpoint!.items.at(-1)!.hash!, cash);

    if (checkpoint!.phase === 'selling' || checkpoint!.phase === 'sell-failed' || checkpoint!.phase === 'sale-confirmed') {
      const receipt = checkpoint!.saleHash === null ? null : await wallet.receipt(checkpoint!.saleHash);
      if (receipt?.status === 'confirmed' && -receivedIn(receipt, identity.basket, identity.owner) === shares) {
        const received = receivedIn(receipt, checkpoint!.quoteToken, identity.owner);
        if (received > 0n) return complete(checkpoint!.saleHash!, cash + received);
      }
      if (receipt?.status === 'reverted' || checkpoint!.phase === 'sell-failed' && (checkpoint!.saleHash === null || receipt !== null)) {
        if (receipt?.status === 'confirmed' && (receivedIn(receipt, identity.basket, identity.owner) !== 0n || receivedIn(receipt, checkpoint!.quoteToken, identity.owner) !== 0n)) return stop('The failed conversion receipt contains unexpected asset movements. No additional sale was sent.');
        save({ ...checkpoint!, phase: 'assets-ready', saleHash: null });
      }
      else return stop('The conversion receipt is unresolved. No second sale will be sent.', true);
    }
    if (!connected()) return stop('Assets were withdrawn. Reconnect the original account to convert them to USDG.');
    onProgress?.('refresh');
    const [balance, quote] = await Promise.all([
      ports.trade.balanceOf(identity.basket, identity.owner),
      quoteSwap(ports, { basket: identity.basket, side: 'sell', amountIn: shares }),
    ]);
    if (balance === null || balance < shares) return stop('The withdrawn share balance is unavailable. No additional removal will be sent.');
    if (quote.status !== 'ok' || quote.quote.amountOut <= 0n) return stop('Assets are in your wallet, but their USDG conversion is unavailable. Retry converts them without another withdrawal.');
    if (quote.quote.amountIn !== shares || !same(quote.quote.tokenIn.address, identity.basket) || !same(quote.quote.tokenOut.address, checkpoint!.quoteToken)) return stop('The sale quote does not match the withdrawn assets. No sale was sent.');
    if (!connected()) return stop('The account changed. The withdrawn assets remain in the original wallet.');
    save({ ...checkpoint!, phase: 'selling', saleHash: null });
    onProgress?.('convert');
    const result = await ports.trade.swap({ basket: identity.basket, side: 'sell', amountIn: shares }, minOutOf(quote.quote.amountOut, SLIPPAGE_BPS), (state) => {
      if (state.kind === 'pending' || state.kind === 'confirmed') save({ ...checkpoint!, saleHash: state.hash });
    });
    if (result.kind !== 'sent') {
      save({ ...checkpoint!, phase: 'sell-failed' });
      return stop('Assets were withdrawn, but the sale did not complete. Retry converts only those received assets.', checkpoint!.saleHash !== null);
    }
    save({ ...checkpoint!, phase: 'sale-confirmed', saleHash: result.hash });
    const receipt = await wallet.receipt(result.hash);
    if (receipt === null) return stop('The sale is submitted, but its receipt is unavailable. Cash has not been counted as confirmed.', true);
    const received = receivedIn(receipt, checkpoint!.quoteToken, identity.owner);
    if (receipt.status !== 'confirmed' || -receivedIn(receipt, identity.basket, identity.owner) !== shares || received <= 0n) return stop('The conversion receipt does not match this withdrawal.');
    return complete(result.hash, cash + received);
  } catch {
    return stop(checkpoint === null ? 'The withdrawal could not be prepared. No principal was removed.' : 'The operation stopped. Confirmed steps remain saved and will not be repeated.', checkpoint?.phase === 'selling' || checkpoint?.phase === 'sale-confirmed' || checkpoint?.items.some((item) => item.state === 'pending'));
  }
}
