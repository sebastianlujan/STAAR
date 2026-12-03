import { decodeFunctionResult, encodeFunctionData } from 'viem';
import type { Capability, TxResult } from '../../application/ports/capability';
import { NotEnoughLiquidity, type PoolQuote, type TradePort } from '../../application/ports/trade';
import type { TxRequest, WalletPort } from '../../application/ports/wallet';
import { spotOutOf } from '../../domain/pool';
import type { Address } from '../../domain/types';
import { quoterAbi, stateViewAbi, tokenAbi, vaultAbi } from './abi';
import type { ForkClient } from './client';
import { PortFailure, unavailable } from './errors';
import { encodeVaultClaim, encodeVaultRedeem } from './encode/starr';
import { selectorOfError } from './revert';
import { guarded, signerOf } from './sendPlan';
import { planSwap } from './swap';
import { planMint } from './vault';
import type { PoolKeys } from './poolKey';
import type { createTokenReader } from './token';

export type TradeDeps = { claimDeployed: boolean; client: ForkClient; quoter: Address; stateView: Address; router: Address; permit2: Address; wallet: WalletPort; keys: PoolKeys; tokenOf: ReturnType<typeof createTokenReader> };

const MAX_UINT128 = (1n << 128n) - 1n;
// V4Quoter NotEnoughLiquidity(bytes32): the pool ran out of range before filling the size
const NOT_ENOUGH_LIQUIDITY = '0x7a5ed734';

export function createForkTrade({ claimDeployed, client, quoter, stateView, router, permit2, wallet, keys, tokenOf }: TradeDeps): TradePort {
  return {
    capability: (feature): Capability => (feature === 'claimOwed' && !claimDeployed ? 'unavailable' : signerOf(wallet) !== null ? 'live' : 'preview'),
    async quote({ basket, side, amountIn }): Promise<PoolQuote> {
      if (amountIn <= 0n || amountIn > MAX_UINT128) throw new PortFailure({ kind: 'invalid', detail: 'amount out of range' });
      const { number: blockNumber } = await client.getBlock({ blockTag: 'latest' });
      const { key, poolId } = await keys(basket, blockNumber);
      const zeroForOne = side === 'sell';
      const data = encodeFunctionData({ abi: quoterAbi, functionName: 'quoteExactInputSingle', args: [{ poolKey: key, zeroForOne, exactAmount: amountIn, hookData: '0x' }] });
      const [quoted, slot0, token0, token1] = await Promise.all([
        client.call({ to: quoter, data, blockNumber }).catch((error: unknown) => {
          if (selectorOfError(error) === NOT_ENOUGH_LIQUIDITY) throw new NotEnoughLiquidity();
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
    swap: ({ basket, side, amountIn }, minOut, onState) =>
      guarded(wallet, async (user): Promise<readonly TxRequest[] | TxResult> => {
        if (amountIn <= 0n || amountIn > MAX_UINT128) return { kind: 'rejected', error: { kind: 'invalid', detail: 'amount out of range' } };
        const { number: blockNumber, timestamp: now } = await client.getBlock({ blockTag: 'latest' });
        const { key } = await keys(basket, blockNumber);
        return planSwap({ client, router, permit2, user, key, zeroForOne: side === 'sell', amountIn, minOut, blockNumber, now });
      }, onState),
    mint: (basket, shares, onState) => guarded(wallet, (user) => planMint(client, basket, user, shares), onState),
    redeem: (basket, shares, onState) => guarded(wallet, async (user) => [encodeVaultRedeem(basket, shares, user)], onState),
    balanceOf: (token, owner) => client.readContract({ address: token, abi: tokenAbi, functionName: 'balanceOf', args: [owner] }),
    claimOwed: (basket, token, onState) => (claimDeployed ? guarded(wallet, async (user) => [encodeVaultClaim(basket, token, user)], onState) : unavailable()),
    owedOf: (basket, token, owner) => client.readContract({ address: basket, abi: vaultAbi, functionName: 'owed', args: [token, owner] }),
  };
}
