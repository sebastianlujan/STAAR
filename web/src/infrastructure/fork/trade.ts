import { decodeFunctionResult, encodeFunctionData } from 'viem';
import type { Capability, TxResult } from '../../application/ports/capability';
import type { PoolQuote, TradePort } from '../../application/ports/trade';
import type { TxState, WalletPort } from '../../application/ports/wallet';
import { spotOutOf } from '../../domain/pool';
import type { Address } from '../../domain/types';
import { quoterAbi, stateViewAbi } from './abi';
import type { ForkClient } from './client';
import { PortFailure, unavailable } from './errors';
import { planSwap } from './swap';
import type { PoolKeys } from './poolKey';
import type { createTokenReader } from './token';

export type TradeDeps = { client: ForkClient; quoter: Address; stateView: Address; router: Address; permit2: Address; wallet: WalletPort; keys: PoolKeys; tokenOf: ReturnType<typeof createTokenReader> };

const MAX_UINT128 = (1n << 128n) - 1n;

export function createForkTrade({ client, quoter, stateView, router, permit2, wallet, keys, tokenOf }: TradeDeps): TradePort {
  const canSign = (): boolean => {
    const state = wallet.state();
    return state.kind === 'connected' && state.onForkChain;
  };
  return {
    capability: (feature): Capability => (feature === 'long' && canSign() ? 'live' : 'preview'),
    async quote({ basket, side, amountIn }): Promise<PoolQuote> {
      if (amountIn <= 0n || amountIn > MAX_UINT128) throw new PortFailure({ kind: 'invalid', detail: 'amount out of range' });
      const { number: blockNumber } = await client.getBlock({ blockTag: 'latest' });
      const { key, poolId } = await keys(basket, blockNumber);
      const zeroForOne = side === 'sell';
      const data = encodeFunctionData({ abi: quoterAbi, functionName: 'quoteExactInputSingle', args: [{ poolKey: key, zeroForOne, exactAmount: amountIn, hookData: '0x' }] });
      const [quoted, slot0, token0, token1] = await Promise.all([
        client.call({ to: quoter, data, blockNumber }).catch((error: unknown) => {
          throw new PortFailure({ kind: 'reverted', reason: error instanceof Error ? error.message.split('\n')[0] ?? 'reverted' : 'reverted' });
        }),
        client.readContract({ address: stateView, abi: stateViewAbi, functionName: 'getSlot0', args: [poolId], blockNumber }),
        tokenOf(key.currency0),
        tokenOf(key.currency1),
      ]);
      const [amountOut] = decodeFunctionResult({ abi: quoterAbi, functionName: 'quoteExactInputSingle', data: quoted.data ?? '0x' });
      return {
        amountIn,
        amountOut,
        spotAmountOut: spotOutOf(amountIn, slot0[0], zeroForOne),
        tokenIn: zeroForOne ? token0 : token1,
        tokenOut: zeroForOne ? token1 : token0,
        venue: 'referencePool',
      };
    },
    async swap({ basket, side, amountIn }, minOut): Promise<TxResult> {
      const state = wallet.state();
      if (state.kind !== 'connected' || !state.onForkChain) return { kind: 'unavailable' };
      if (amountIn <= 0n || amountIn > MAX_UINT128) return { kind: 'rejected', error: { kind: 'invalid', detail: 'amount out of range' } };
      try {
        const { number: blockNumber, timestamp: now } = await client.getBlock({ blockTag: 'latest' });
        const { key } = await keys(basket, blockNumber);
        const steps = await planSwap({ client, router, permit2, user: state.address, key, zeroForOne: side === 'sell', amountIn, minOut, blockNumber, now });
        let last: TxState = { kind: 'idle' };
        for (const step of steps) {
          last = await wallet.send(step);
          if (last.kind !== 'confirmed') break;
        }
        return last.kind === 'confirmed' ? { kind: 'sent', hash: last.hash } : { kind: 'rejected', error: { kind: 'reverted', reason: last.kind === 'reverted' ? last.reason : 'The transaction did not finish.' } };
      } catch {
        return { kind: 'rejected', error: { kind: 'unreachable' } };
      }
    },
    mint: unavailable,
    redeem: unavailable,
  };
}
