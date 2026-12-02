import type { TxRequest } from '../../application/ports/wallet';
import { mulDivUp, WAD } from '../../domain/wad';
import type { Address } from '../../domain/types';
import { tokenAbi, vaultAbi } from './abi';
import type { ForkClient } from './client';
import { encodeVaultMint } from './encode/starr';
import { erc20Approve } from './encode/uniswap';

// each leg is pulled with transferFrom for ceil(shares * units / 1e18), so approve exactly that
export async function planMint(client: ForkClient, vault: Address, user: Address, shares: bigint): Promise<TxRequest[]> {
  const { number: blockNumber } = await client.getBlock({ blockTag: 'latest' });
  const [tokens, units] = await client.readContract({ address: vault, abi: vaultAbi, functionName: 'legs', blockNumber });
  const approvals = await Promise.all(
    tokens.map(async (token, i): Promise<TxRequest[]> => {
      const need = mulDivUp(shares, units[i] ?? 0n, WAD);
      const allowed = await client.readContract({ address: token, abi: tokenAbi, functionName: 'allowance', args: [user, vault], blockNumber });
      return allowed < need ? [erc20Approve(token, vault, need)] : [];
    }),
  );
  return [...approvals.flat(), encodeVaultMint(vault, shares, user)];
}
