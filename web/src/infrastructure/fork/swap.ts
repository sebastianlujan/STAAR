import type { Address } from '../../domain/types';
import type { TxRequest } from '../../application/ports/wallet';
import { permit2Abi, tokenAbi } from './abi';
import type { ForkClient } from './client';
import { erc20Approve, encodeSwapExactIn, permit2Approve } from './encode/uniswap';
import type { PoolKey } from './poolKey';

const MAX_UINT256 = (1n << 256n) - 1n;
const PERMIT_TTL = 1800n;
const SWAP_TTL = 1200n;

export type SwapPlanInput = { client: ForkClient; router: Address; permit2: Address; user: Address; key: PoolKey; zeroForOne: boolean; amountIn: bigint; minOut: bigint; blockNumber: bigint; now: bigint };

// the basket needs no approvals: its vault reports an infinite Permit2 allowance
export async function planSwap({ client, router, permit2, user, key, zeroForOne, amountIn, minOut, blockNumber, now }: SwapPlanInput): Promise<TxRequest[]> {
  const tokenIn = zeroForOne ? key.currency0 : key.currency1;
  const plan: TxRequest[] = [];
  if (!zeroForOne) {
    const toPermit2 = await client.readContract({ address: tokenIn, abi: tokenAbi, functionName: 'allowance', args: [user, permit2], blockNumber });
    if (toPermit2 < amountIn) plan.push(erc20Approve(tokenIn, permit2, MAX_UINT256));
  }
  const [granted, expiration] = await client.readContract({ address: permit2, abi: permit2Abi, functionName: 'allowance', args: [user, tokenIn, router], blockNumber });
  if (granted < amountIn || BigInt(expiration) <= now) plan.push(permit2Approve(permit2, tokenIn, router, amountIn, Number(now + PERMIT_TTL)));
  plan.push(encodeSwapExactIn({ router, key, zeroForOne, amountIn, minOut, deadline: now + SWAP_TTL }));
  return plan;
}
