import { describe, expect, it } from 'vitest';
import type { DepositCheckpoint } from '../../application/use-cases/depositLiquidity';
import type { WithdrawalCheckpoint } from '../../application/use-cases/withdrawLiquidity';
import type { Address, Hex } from '../../domain/types';
import { readDeposit, writeDeposit } from './liquidityDepositStore';
import { readWithdrawal, writeWithdrawal } from './liquidityWithdrawalStore';

const owner = `0x${'a'.repeat(40)}` as Address;
const basket = `0x${'b'.repeat(40)}` as Address;
const quoteToken = `0x${'c'.repeat(40)}` as Address;
const hash = `0x${'d'.repeat(64)}` as Hex;
const identity = { chainId: 466399, owner, basket, budget: 500_000_000n };
const deposit: DepositCheckpoint = { ...identity, version: 1, phase: 'mint-failed', quoteToken, purchase: 250_000_000n, remaining: 250_000_000n, beforeShares: 0n, minimumShares: 1n, acquiredShares: 1234567890123456789n, swapHash: hash, pendingHash: null };
const withdrawal: WithdrawalCheckpoint = { ...identity, version: 1, phase: 'removing', quoteToken, principal: 600_000_000n, removed: 499_999_999n, saleHash: null, items: [{ tokenId: 7n, liquidity: 1234567890123456789n, beforeLiquidity: 2234567890123456789n, hash, state: 'done', amount0: 7n, amount1: 8n }, { tokenId: 8n, liquidity: 99n, beforeLiquidity: 100n, hash: null, state: 'idle', amount0: 0n, amount1: 0n }] };
function storage() {
  const values = new Map<string, string>();
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
}

describe('liquidity recovery storage', () => {
  it('round-trips exact bigint amounts and partial position progress', () => {
    const store = storage();
    writeDeposit(store, identity, deposit); writeWithdrawal(store, identity, withdrawal);
    expect(readDeposit(store, identity.chainId, owner, basket)).toEqual(deposit);
    expect(readWithdrawal(store, identity.chainId, owner, basket)).toEqual(withdrawal);
  });

  it('isolates operations by network, owner and basket, normalizing address case', () => {
    const store = storage(); writeDeposit(store, identity, deposit);
    expect(readDeposit(store, identity.chainId, `0x${'A'.repeat(40)}`, basket)).toEqual(deposit);
    expect(readDeposit(store, 1, owner, basket)).toBeNull();
    expect(readDeposit(store, identity.chainId, quoteToken, basket)).toBeNull();
    expect(readDeposit(store, identity.chainId, owner, quoteToken)).toBeNull();
    expect(readWithdrawal(store, identity.chainId, owner, basket)).toBeNull();
  });

  it('retains a malformed or over-budget deposit rather than silently permitting a new purchase', () => {
    for (const raw of ['{broken', JSON.stringify({ ...deposit, remaining: 500_000_000n }, (_key, value) => typeof value === 'bigint' ? String(value) : value)]) {
      const store = storage(); writeDeposit(store, identity, deposit);
      const key = [...store.values.keys()][0]!; store.setItem(key, raw);
      expect(() => readDeposit(store, identity.chainId, owner, basket)).toThrow('unfinished deposit');
      expect(store.getItem(key)).toBe(raw);
    }
  });

  it('rejects duplicate withdrawal positions and preserves the record for recovery', () => {
    const store = storage(); writeWithdrawal(store, identity, { ...withdrawal, items: [withdrawal.items[0]!, withdrawal.items[0]!] });
    const before = [...store.values.values()][0];
    expect(() => readWithdrawal(store, identity.chainId, owner, basket)).toThrow('unfinished withdrawal');
    expect([...store.values.values()][0]).toBe(before);
  });

  it('clears only the completed operation', () => {
    const store = storage(); writeDeposit(store, identity, deposit); writeWithdrawal(store, identity, withdrawal);
    writeDeposit(store, identity, null);
    expect(readDeposit(store, identity.chainId, owner, basket)).toBeNull();
    expect(readWithdrawal(store, identity.chainId, owner, basket)).toEqual(withdrawal);
  });
});
