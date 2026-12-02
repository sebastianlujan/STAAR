import { encodeAbiParameters, keccak256 } from 'viem';
import type { Address, Hex } from '../../domain/types';
import type { ForkConfig } from '../config';
import { hookAbi } from './abi';
import { lower, type ForkClient } from './client';
import { PortFailure } from './errors';

export type PoolKey = { currency0: Address; currency1: Address; fee: number; tickSpacing: number; hooks: Address };
export type KeyedPool = { key: PoolKey; poolId: Hex };
export type PoolKeys = (basket: Address, blockNumber: bigint) => Promise<KeyedPool>;

const KEY_TYPES = [{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }] as const;

export function createPoolKeys(client: ForkClient, hook: Address, baskets: ForkConfig['baskets']): PoolKeys {
  const cache = new Map<Address, Promise<KeyedPool>>();
  return (basket, blockNumber) => {
    const known = cache.get(lower(basket)) ?? derive(basket, blockNumber);
    cache.set(lower(basket), known);
    known.catch(() => cache.delete(lower(basket)));
    return known;
  };

  async function derive(basket: Address, blockNumber: bigint): Promise<KeyedPool> {
    const key = await client.readContract({ address: hook, abi: hookAbi, functionName: 'poolKeyOf', args: [basket], blockNumber });
    const poolId = keccak256(encodeAbiParameters(KEY_TYPES, [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks]));
    const expected = baskets.find((b) => lower(b.vault) === lower(basket))?.poolId;
    if (expected !== undefined && expected.toLowerCase() !== poolId) throw new PortFailure({ kind: 'invalid', detail: 'pool id mismatch' });
    return { key, poolId };
  }
}
