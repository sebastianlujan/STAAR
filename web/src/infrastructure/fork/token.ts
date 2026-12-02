import type { Address, TokenRef } from '../../domain/types';
import { tokenAbi } from './abi';
import { lower, orNull, type ForkClient } from './client';

export function createTokenReader(client: ForkClient): (address: Address) => Promise<TokenRef> {
  const cache = new Map<Address, Promise<TokenRef>>();
  return (address) => {
    const key = lower(address);
    const known = cache.get(key) ?? Promise.all([
      orNull(client.readContract({ address, abi: tokenAbi, functionName: 'symbol' })),
      client.readContract({ address, abi: tokenAbi, functionName: 'decimals' }),
    ]).then(([symbol, decimals]) => ({ address: key, symbol: symbol ?? key.slice(0, 6), decimals }));
    cache.set(key, known);
    known.catch(() => cache.delete(key));
    return known;
  };
}
