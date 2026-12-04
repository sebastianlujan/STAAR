import { describe, expect, it, vi } from 'vitest';
import { BASKET, USDG, createFakePorts, samplePool } from '../testing/fakes';
import type { LiquidityOrder, Position } from '../ports/pool';
import type { SwapRequest } from '../ports/trade';
import type { TxProgress, WalletPort, WalletReceipt } from '../ports/wallet';
import type { Address, Hex } from '../../domain/types';
import { liquidityForAmounts, rangeAround } from '../../domain/liquidity';
import { positionAmounts } from '../../domain/liquidityDeposit';
import { depositLiquidity, type DepositCheckpoint } from './depositLiquidity';
import { withdrawLiquidity, type WithdrawalCheckpoint } from './withdrawLiquidity';

const OWNER = '0x0000000000000000000000000000000000000001' as Address;
const OTHER = '0x0000000000000000000000000000000000000002' as Address;
const POOL = '0x0000000000000000000000000000000000000003' as Address;
const SHARE = { address: BASKET, symbol: 'TECH', decimals: 18 };
const UNIT = 10n ** 6n;
const SHARE_UNIT = 10n ** 18n;
const hashOf = (value: number) => `0x${value.toString(16).padStart(64, '0')}` as Hex;
const rejected = { kind: 'rejected', error: { kind: 'reverted', reason: 'Rejected in wallet' } } as const;

function world() {
  const ports = createFakePorts();
  const pool = { ...samplePool, currencies: [SHARE, USDG] as const, sqrtPriceX96: (1n << 96n) / 1_000_000n, tick: -276325 };
  const state = {
    owner: OWNER, cash: 10_000n * UNIT, shares: 1_000n * SHARE_UNIT, nonce: 1,
    failMint: false, failSale: false, failRemoval: null as bigint | null,
    unknownMint: false, unknownSale: false, unknownRemoval: false,
    changeOwnerAfterPurchase: false, incomingUnrelatedShares: 0n,
    deposit: null as DepositCheckpoint | null, withdrawal: null as WithdrawalCheckpoint | null,
  };
  const receipts = new Map<Hex, WalletReceipt>();
  const hidden = new Set<Hex>();
  const minted = new Map<Hex, bigint>();
  const positions = new Map<bigint, Position>();
  const receipt = (hash: Hex, changes: readonly [Address, bigint][]) => receipts.set(hash, { status: 'confirmed', transfers: changes.filter(([, amount]) => amount !== 0n).map(([token, amount]) => ({ token, from: amount < 0n ? OWNER : POOL, to: amount < 0n ? POOL : OWNER, amount: amount < 0n ? -amount : amount })) });
  const wallet: WalletPort = {
    state: () => ({ kind: 'connected', address: state.owner, onForkChain: true }), watch: () => () => undefined,
    connect: async () => wallet.state(), switchToFork: async () => wallet.state(), send: async () => ({ kind: 'idle' }), claimFaucet: async () => ({ kind: 'failed', message: 'unused' }),
    receipt: async (hash) => hidden.has(hash) ? null : receipts.get(hash) ?? null,
  };
  ports.pool.readPool = vi.fn(async () => pool);
  ports.pool.readPositions = vi.fn(async (_basket: Address, ids: readonly bigint[], owner?: Address) => owner !== undefined && owner !== OWNER ? [] : ids.flatMap((id) => { const position = positions.get(id); return position && position.liquidity > 0n ? [{ ...position }] : []; }));
  ports.pool.mintedPosition = vi.fn(async (hash) => { if (hidden.has(hash)) throw new Error('pending'); return minted.get(hash) ?? null; });
  ports.trade.balanceOf = vi.fn(async (token) => token === BASKET ? state.shares : state.cash);
  ports.trade.quote = vi.fn(async (request) => ({ amountIn: request.amountIn, amountOut: request.side === 'buy' ? request.amountIn * 10n ** 12n : request.amountIn / 10n ** 12n, spotAmountOut: request.side === 'buy' ? request.amountIn * 10n ** 12n : request.amountIn / 10n ** 12n, tokenIn: request.side === 'buy' ? USDG : SHARE, tokenOut: request.side === 'buy' ? SHARE : USDG, venue: 'basketPool' as const }));
  ports.trade.swap = vi.fn(async (request: SwapRequest, _minOut: bigint, progress?: TxProgress) => {
    if (request.side === 'sell' && state.failSale) { state.failSale = false; return rejected; }
    const hash = hashOf(state.nonce++);
    progress?.({ kind: 'pending', hash });
    if (request.side === 'buy') {
      const acquired = request.amountIn * 10n ** 12n;
      state.cash -= request.amountIn; state.shares += acquired + state.incomingUnrelatedShares;
      receipt(hash, [[USDG.address, -request.amountIn], [BASKET, acquired]]);
      if (state.changeOwnerAfterPurchase) state.owner = OTHER;
    } else {
      const received = request.amountIn / 10n ** 12n;
      state.shares -= request.amountIn; state.cash += received;
      receipt(hash, [[BASKET, -request.amountIn], [USDG.address, received]]);
      if (state.unknownSale) { hidden.add(hash); return rejected; }
    }
    progress?.({ kind: 'confirmed', hash });
    return { kind: 'sent' as const, hash };
  });
  ports.pool.addLiquidity = vi.fn(async (order: LiquidityOrder, progress?: TxProgress) => {
    if (state.failMint) { state.failMint = false; return rejected; }
    const hash = hashOf(state.nonce++);
    progress?.({ kind: 'pending', hash });
    state.shares -= order.amount0Max; state.cash -= order.amount1Max;
    receipt(hash, [[BASKET, -order.amount0Max], [USDG.address, -order.amount1Max]]);
    minted.set(hash, 10n);
    if (state.unknownMint) { hidden.add(hash); return rejected; }
    progress?.({ kind: 'confirmed', hash });
    return { kind: 'sent' as const, hash };
  });
  ports.pool.removeLiquidity = vi.fn(async (tokenId: bigint, liquidity: bigint, progress?: TxProgress) => {
    if (state.failRemoval === tokenId) { state.failRemoval = null; return rejected; }
    const position = positions.get(tokenId)!;
    const amounts = positionAmounts(pool.sqrtPriceX96, { ...position, liquidity });
    const hash = hashOf(state.nonce++);
    progress?.({ kind: 'pending', hash });
    positions.set(tokenId, { ...position, liquidity: position.liquidity - liquidity });
    state.shares += amounts[0]; state.cash += amounts[1];
    receipt(hash, [[BASKET, amounts[0]], [USDG.address, amounts[1]]]);
    if (state.unknownRemoval) { hidden.add(hash); return rejected; }
    progress?.({ kind: 'confirmed', hash });
    return { kind: 'sent' as const, hash };
  });
  const identity = (budget = 500n * UNIT) => ({ chainId: 466399, owner: OWNER, basket: BASKET, budget });
  const depositDeps = () => ({ ports, wallet, persist: (next: DepositCheckpoint | null) => { state.deposit = next; } });
  const withdrawalDeps = () => ({ ports, wallet, persist: (next: WithdrawalCheckpoint | null) => { state.withdrawal = next; } });
  const seedPositions = () => {
    const bounds = rangeAround(pool.tick, pool.tickSpacing, null);
    const liquidity = liquidityForAmounts(pool.sqrtPriceX96, bounds.tickLower, bounds.tickUpper, 50n * SHARE_UNIT, 50n * UNIT);
    for (const tokenId of [1n, 2n]) positions.set(tokenId, { tokenId, ...bounds, liquidity });
  };
  return { ports, wallet, state, receipts, hidden, positions, identity, depositDeps, withdrawalDeps, seedPositions };
}

describe('staged USDG deposits', () => {
  it('can retry after a confirmed approval and rejected purchase without losing the budget', async () => {
    const w = world(); const purchase = w.ports.trade.swap;
    w.ports.trade.swap = vi.fn(async (request, minOut, progress) => {
      const approval = hashOf(999);
      if (!w.receipts.has(approval)) {
        w.receipts.set(approval, { status: 'confirmed', transfers: [] });
        progress?.({ kind: 'pending', hash: approval });
        progress?.({ kind: 'confirmed', hash: approval });
        return rejected;
      }
      return purchase(request, minOut, progress);
    });
    await depositLiquidity(w.depositDeps(), w.identity());
    expect(w.state.deposit?.phase).toBe('purchase-failed');
    expect(w.state.cash).toBe(10_000n * UNIT);
    expect(await depositLiquidity(w.depositDeps(), w.identity(), w.state.deposit)).toMatchObject({ kind: 'complete' });
    expect(purchase).toHaveBeenCalledTimes(1);
    expect(w.state.cash).toBe(9_500n * UNIT);
  });

  it('never repeats a purchase whose receipt is unavailable after submission', async () => {
    const w = world(); const purchase = w.ports.trade.swap;
    w.ports.trade.swap = vi.fn(async (request, minOut, progress) => {
      const result = await purchase(request, minOut, progress);
      if (result.kind === 'sent') w.hidden.add(result.hash);
      return rejected;
    });
    await depositLiquidity(w.depositDeps(), w.identity());
    expect(await depositLiquidity(w.depositDeps(), w.identity(), w.state.deposit)).toMatchObject({ kind: 'pending' });
    expect(purchase).toHaveBeenCalledTimes(1);
    w.hidden.clear();
    expect(await depositLiquidity(w.depositDeps(), w.identity(), w.state.deposit)).toMatchObject({ kind: 'complete' });
    expect(purchase).toHaveBeenCalledTimes(1);
  });

  it('rejects a mismatched quote before spending the deposit budget', async () => {
    const w = world();
    const original = w.ports.trade.quote;
    w.ports.trade.quote = async (request) => ({ ...await original(request), amountIn: request.amountIn + 1n });
    expect(await depositLiquidity(w.depositDeps(), w.identity())).toMatchObject({ kind: 'blocked' });
    expect(w.ports.trade.swap).not.toHaveBeenCalled();
  });
  it('spends no more than the USDG budget and supplies only shares proved by its purchase receipt', async () => {
    const w = world(); w.state.incomingUnrelatedShares = 7n * SHARE_UNIT;
    const before = w.state.cash;
    expect(await depositLiquidity(w.depositDeps(), w.identity())).toMatchObject({ kind: 'complete' });
    const [order] = vi.mocked(w.ports.pool.addLiquidity).mock.calls[0]!;
    const [purchase] = vi.mocked(w.ports.trade.swap).mock.calls[0]!;
    expect(purchase.amountIn + order.amount1Max).toBeLessThanOrEqual(w.identity().budget);
    expect(order.amount0Max).toBe(250n * SHARE_UNIT);
    expect(w.state.shares).toBe(1_007n * SHARE_UNIT);
    expect(before - w.state.cash).toBe(500n * UNIT);
    expect(w.state.deposit).toBeNull();
  });

  it('retries a failed mint without repeating its confirmed purchase', async () => {
    const w = world(); w.state.failMint = true;
    expect(await depositLiquidity(w.depositDeps(), w.identity())).toMatchObject({ kind: 'partial' });
    expect(w.state.deposit?.phase).toBe('mint-failed');
    expect(await depositLiquidity(w.depositDeps(), w.identity(), w.state.deposit)).toMatchObject({ kind: 'complete' });
    expect(w.ports.trade.swap).toHaveBeenCalledTimes(1);
    expect(w.ports.pool.addLiquidity).toHaveBeenCalledTimes(2);
    expect(w.state.cash).toBe(9_500n * UNIT);
  });

  it('keeps an unknown mint receipt unresolved and recognizes it later without another mint', async () => {
    const w = world(); w.state.unknownMint = true;
    expect(await depositLiquidity(w.depositDeps(), w.identity())).toMatchObject({ kind: 'pending' });
    expect(await depositLiquidity(w.depositDeps(), w.identity(), w.state.deposit)).toMatchObject({ kind: 'pending' });
    expect(w.ports.pool.addLiquidity).toHaveBeenCalledTimes(1);
    w.hidden.clear();
    expect(await depositLiquidity(w.depositDeps(), w.identity(), w.state.deposit)).toMatchObject({ kind: 'complete' });
    expect(w.ports.trade.swap).toHaveBeenCalledTimes(1);
    expect(w.ports.pool.addLiquidity).toHaveBeenCalledTimes(1);
  });

  it('binds recovery to the original account, chain, basket and budget', async () => {
    const w = world(); w.state.failMint = true;
    await depositLiquidity(w.depositDeps(), w.identity());
    for (const change of [{ owner: OTHER }, { chainId: 1 }, { basket: OTHER }, { budget: 501n * UNIT }]) {
      expect(await depositLiquidity(w.depositDeps(), { ...w.identity(), ...change }, w.state.deposit)).toMatchObject({ kind: 'partial' });
    }
    expect(w.ports.trade.swap).toHaveBeenCalledTimes(1);
    expect(w.ports.pool.addLiquidity).toHaveBeenCalledTimes(1);
  });

  it('keeps purchased assets when the wallet changes and refuses to mint from the new account', async () => {
    const w = world(); w.state.changeOwnerAfterPurchase = true;
    expect(await depositLiquidity(w.depositDeps(), w.identity())).toMatchObject({ kind: 'partial' });
    expect(w.ports.pool.addLiquidity).not.toHaveBeenCalled();
    expect(w.state.shares).toBe(1_250n * SHARE_UNIT);
    w.state.owner = OWNER;
    expect(await depositLiquidity(w.depositDeps(), w.identity(), w.state.deposit)).toMatchObject({ kind: 'complete' });
    expect(w.ports.trade.swap).toHaveBeenCalledTimes(1);
  });

  it('does not begin when cash or durable recovery storage is unavailable', async () => {
    const w = world(); w.state.cash = 499n * UNIT;
    expect(await depositLiquidity(w.depositDeps(), w.identity())).toMatchObject({ kind: 'blocked' });
    w.state.cash = 1_000n * UNIT;
    expect(await depositLiquidity({ ...w.depositDeps(), persist: () => { throw new Error('storage denied'); } }, w.identity())).toMatchObject({ kind: 'blocked' });
    expect(w.ports.trade.swap).not.toHaveBeenCalled();
  });
});

describe('staged USDG withdrawals', () => {
  it('does not resell existing holdings after a failed conversion has unexpected asset movements', async () => {
    const w = world(); w.seedPositions(); w.state.unknownSale = true;
    const identity = w.identity(50n * UNIT);
    await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n]);
    const hash = w.state.withdrawal!.saleHash!;
    const receipt = w.receipts.get(hash)!;
    w.receipts.set(hash, { ...receipt, transfers: receipt.transfers.filter((transfer) => transfer.token === BASKET) });
    w.hidden.clear();
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n], w.state.withdrawal)).toMatchObject({ kind: 'partial' });
    expect(w.ports.trade.swap).toHaveBeenCalledTimes(1);
    expect(w.ports.pool.removeLiquidity).toHaveBeenCalledTimes(1);
    expect(w.state.shares).toBe(1_000n * SHARE_UNIT);
  });

  it('keeps withdrawn assets when the conversion quote does not match them', async () => {
    const w = world(); w.seedPositions();
    const original = w.ports.trade.quote;
    w.ports.trade.quote = async (request) => ({ ...await original(request), tokenOut: SHARE });
    expect(await withdrawLiquidity(w.withdrawalDeps(), w.identity(50n * UNIT), [1n, 2n])).toMatchObject({ kind: 'partial' });
    expect(w.ports.trade.swap).not.toHaveBeenCalled();
    expect(w.state.shares).toBeGreaterThan(1_000n * SHARE_UNIT);
  });

  it('spans owned positions and sells only assets received by those withdrawals', async () => {
    const w = world(); w.seedPositions(); const before = w.state.cash;
    const result = await withdrawLiquidity(w.withdrawalDeps(), w.identity(150n * UNIT), [1n, 2n]);
    expect(result.kind).toBe('complete');
    expect(vi.mocked(w.ports.pool.removeLiquidity).mock.calls.map(([id]) => id)).toEqual([1n, 2n]);
    expect(w.positions.get(1n)!.liquidity).toBe(0n);
    expect(w.positions.get(2n)!.liquidity).toBeGreaterThan(0n);
    expect(w.state.shares).toBe(1_000n * SHARE_UNIT);
    if (result.kind === 'complete') {
      expect(result.cashReceived).toBe(w.state.cash - before);
      expect(result.principalRemoved).toBeLessThanOrEqual(150n * UNIT);
      expect(150n * UNIT - result.principalRemoved).toBeLessThan(5n);
    }
  });

  it('retries the conversion without withdrawing principal again', async () => {
    const w = world(); w.seedPositions(); w.state.failSale = true;
    const identity = w.identity(150n * UNIT);
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n])).toMatchObject({ kind: 'partial' });
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n], w.state.withdrawal)).toMatchObject({ kind: 'complete' });
    expect(w.ports.pool.removeLiquidity).toHaveBeenCalledTimes(2);
    expect(w.ports.trade.swap).toHaveBeenCalledTimes(2);
    expect(w.state.shares).toBe(1_000n * SHARE_UNIT);
  });

  it('resumes after a later position fails without removing the first position twice', async () => {
    const w = world(); w.seedPositions(); w.state.failRemoval = 2n;
    const identity = w.identity(150n * UNIT);
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n])).toMatchObject({ kind: 'partial' });
    expect(w.ports.trade.swap).not.toHaveBeenCalled();
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n], w.state.withdrawal)).toMatchObject({ kind: 'complete' });
    expect(vi.mocked(w.ports.pool.removeLiquidity).mock.calls.map(([id]) => id)).toEqual([1n, 2n, 2n]);
  });

  it('does not repeat a removal with an unknown receipt', async () => {
    const w = world(); w.seedPositions(); w.state.unknownRemoval = true;
    const identity = w.identity(50n * UNIT);
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n])).toMatchObject({ kind: 'pending' });
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n], w.state.withdrawal)).toMatchObject({ kind: 'pending' });
    expect(w.ports.pool.removeLiquidity).toHaveBeenCalledTimes(1);
    w.hidden.clear(); w.state.unknownRemoval = false;
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n], w.state.withdrawal)).toMatchObject({ kind: 'complete' });
    expect(w.ports.pool.removeLiquidity).toHaveBeenCalledTimes(1);
  });

  it('does not count cash or send a second sale while the conversion receipt is unknown', async () => {
    const w = world(); w.seedPositions(); w.state.unknownSale = true;
    const identity = w.identity(50n * UNIT);
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n])).toMatchObject({ kind: 'pending' });
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n], w.state.withdrawal)).toMatchObject({ kind: 'pending' });
    w.hidden.clear();
    expect(await withdrawLiquidity(w.withdrawalDeps(), identity, [1n, 2n], w.state.withdrawal)).toMatchObject({ kind: 'complete' });
    expect(w.ports.trade.swap).toHaveBeenCalledTimes(1);
    expect(w.ports.pool.removeLiquidity).toHaveBeenCalledTimes(1);
  });
});
