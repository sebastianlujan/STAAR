import type { Address } from '../../domain/types';
import type { TxRequest } from '../../application/ports/wallet';
import { planApprovals } from './approvals';
import type { ForkClient } from './client';
import { encodeSwapExactIn } from './encode/uniswap';
import type { PoolKey } from './poolKey';
import { withRentMargin } from './sendPlan';

const SWAP_TTL = 1200n;

export type SwapPlanInput = { client: ForkClient; router: Address; permit2: Address; user: Address; key: PoolKey; zeroForOne: boolean; amountIn: bigint; minOut: bigint; blockNumber: bigint; now: bigint };

export async function planSwap({ client, router, permit2, user, key, zeroForOne, amountIn, minOut, blockNumber, now }: SwapPlanInput): Promise<TxRequest[]> {
  const funds = [{ token: zeroForOne ? key.currency0 : key.currency1, amount: amountIn, viaErc20: !zeroForOne }];
  const approvals = await planApprovals({ client, permit2, spender: router, user, funds, blockNumber, now });
  return [...approvals, withRentMargin(encodeSwapExactIn({ router, key, zeroForOne, amountIn, minOut, deadline: now + SWAP_TTL }))];
}
