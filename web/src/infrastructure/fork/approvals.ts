import type { Address } from '../../domain/types';
import type { TxRequest } from '../../application/ports/wallet';
import { permit2Abi, tokenAbi } from './abi';
import type { ForkClient } from './client';
import { erc20Approve, permit2Approve } from './encode/uniswap';

const MAX_UINT256 = (1n << 256n) - 1n;
const PERMIT_TTL = 1800n;

export type Funding = { token: Address; amount: bigint; viaErc20: boolean };
export type ApprovalInput = { client: ForkClient; permit2: Address; spender: Address; user: Address; funds: readonly Funding[]; blockNumber: bigint; now: bigint };

// the basket needs no ERC-20 step: its vault reports an infinite Permit2 allowance
export async function planApprovals({ client, permit2, spender, user, funds, blockNumber, now }: ApprovalInput): Promise<TxRequest[]> {
  const plan: TxRequest[] = [];
  for (const { token, amount, viaErc20 } of funds) {
    if (viaErc20) {
      const toPermit2 = await client.readContract({ address: token, abi: tokenAbi, functionName: 'allowance', args: [user, permit2], blockNumber });
      if (toPermit2 < amount) plan.push(erc20Approve(token, permit2, MAX_UINT256));
    }
    const [granted, expiration] = await client.readContract({ address: permit2, abi: permit2Abi, functionName: 'allowance', args: [user, token, spender], blockNumber });
    if (granted < amount || BigInt(expiration) <= now) plan.push(permit2Approve(permit2, token, spender, amount, Number(now + PERMIT_TTL)));
  }
  return plan;
}
