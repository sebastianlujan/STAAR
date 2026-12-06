import type { WithdrawalCheckpoint } from '../../application/use-cases/withdrawLiquidity';
import type { Address } from '../../domain/types';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
const keyOf = (chainId: number, owner: Address, basket: Address) => `starr:liquidity-withdrawal:v1:${chainId}:${owner.toLowerCase()}:${basket.toLowerCase()}`;
const address = (value: unknown): value is Address => typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value);
const hash = (value: unknown) => value === null || typeof value === 'string' && /^0x[0-9a-fA-F]{64}$/.test(value);
const amount = (value: unknown): bigint => { if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new Error('invalid amount'); return BigInt(value); };

export function readWithdrawal(storage: Storage, chainId: number, owner: Address, basket: Address): WithdrawalCheckpoint | null {
  const raw = storage.getItem(keyOf(chainId, owner, basket));
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw);
    if (value.version !== 1 || value.chainId !== chainId || !address(value.owner) || !address(value.basket) || !address(value.quoteToken) || value.owner.toLowerCase() !== owner.toLowerCase() || value.basket.toLowerCase() !== basket.toLowerCase() || !['removing', 'assets-ready', 'selling', 'sell-failed', 'sale-confirmed'].includes(value.phase) || !hash(value.saleHash) || !Array.isArray(value.items) || value.items.length === 0) throw new Error('invalid withdrawal');
    value.budget = amount(value.budget); value.principal = amount(value.principal); value.removed = amount(value.removed);
    if (value.budget <= 0n || value.budget > value.principal || value.removed <= 0n || value.removed > value.budget) throw new Error('invalid bounds');
    const seen = new Set<string>();
    for (const item of value.items) {
      for (const field of ['tokenId', 'liquidity', 'beforeLiquidity', 'amount0', 'amount1']) item[field] = amount(item[field]);
      if (!['idle', 'pending', 'done'].includes(item.state) || !hash(item.hash) || item.liquidity <= 0n || item.liquidity > item.beforeLiquidity || seen.has(String(item.tokenId)) || item.state === 'done' && item.hash === null) throw new Error('invalid position');
      seen.add(String(item.tokenId));
    }
    return value as WithdrawalCheckpoint;
  } catch { throw new Error('An unfinished withdrawal record could not be read. Check your wallet before starting another withdrawal.'); }
}

export function writeWithdrawal(storage: Storage, identity: { chainId: number; owner: Address; basket: Address }, checkpoint: WithdrawalCheckpoint | null) {
  const key = keyOf(identity.chainId, identity.owner, identity.basket);
  if (checkpoint === null) storage.removeItem(key);
  else storage.setItem(key, JSON.stringify(checkpoint, (_key, value) => typeof value === 'bigint' ? value.toString() : value));
}
