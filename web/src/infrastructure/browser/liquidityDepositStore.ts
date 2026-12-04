import type { DepositCheckpoint } from '../../application/use-cases/depositLiquidity';
import type { Address } from '../../domain/types';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
const keyOf = (chainId: number, owner: Address, basket: Address) => `starr:liquidity-deposit:v1:${chainId}:${owner.toLowerCase()}:${basket.toLowerCase()}`;
const address = (value: unknown): value is Address => typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value);
const hash = (value: unknown) => value === null || typeof value === 'string' && /^0x[0-9a-fA-F]{64}$/.test(value);

export function readDeposit(storage: Storage, chainId: number, owner: Address, basket: Address): DepositCheckpoint | null {
  const raw = storage.getItem(keyOf(chainId, owner, basket));
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw);
    if (value.version !== 1 || value.chainId !== chainId || !address(value.owner) || !address(value.basket) || !address(value.quoteToken) || value.owner.toLowerCase() !== owner.toLowerCase() || value.basket.toLowerCase() !== basket.toLowerCase() || !['purchasing', 'purchase-failed', 'purchase-confirmed', 'purchased', 'minting', 'mint-failed'].includes(value.phase) || !hash(value.swapHash) || !hash(value.pendingHash)) throw new Error('invalid deposit');
    for (const field of ['budget', 'purchase', 'remaining', 'beforeShares', 'minimumShares', 'acquiredShares']) {
      if (field === 'acquiredShares' && value[field] === null) continue;
      if (typeof value[field] !== 'string' || !/^\d+$/.test(value[field])) throw new Error('invalid amount');
      value[field] = BigInt(value[field]);
    }
    if (value.purchase <= 0n || value.remaining <= 0n || value.purchase + value.remaining !== value.budget || value.minimumShares <= 0n || value.acquiredShares !== null && value.acquiredShares < value.minimumShares) throw new Error('invalid bounds');
    return value as DepositCheckpoint;
  } catch {
    // Do not erase an unreadable record: it may represent an already submitted transaction.
    throw new Error('An unfinished deposit record could not be read. Check your wallet before starting another deposit.');
  }
}

export function writeDeposit(storage: Storage, identity: { chainId: number; owner: Address; basket: Address }, checkpoint: DepositCheckpoint | null) {
  const key = keyOf(identity.chainId, identity.owner, identity.basket);
  if (checkpoint === null) storage.removeItem(key);
  else storage.setItem(key, JSON.stringify(checkpoint, (_key, value) => typeof value === 'bigint' ? value.toString() : value));
}
