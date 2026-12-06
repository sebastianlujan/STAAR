import { describe, expect, it } from 'vitest';
import type { WalletState } from '../../application/ports/wallet';
import type { SwapQuote } from '../../application/use-cases/quoteSwap';
import { parseAmount } from '../../domain/amount';
import { ctaOf, fillOf, freezeReasonOf, heldTextOf, isFrozen, quoteNoteOf, quoteRowsOf, refreshable, sideOf, swapStatusOf, vsNavOf, type CtaInput } from './ticketView';

const connected: WalletState = { kind: 'connected', address: '0x0000000000000000000000000000000000000001', onForkChain: true };
const base: CtaInput = { action: 'buy', short: null, frozen: false, capability: 'live', simulated: false, wallet: connected, hasQuote: true, amountValid: true };
const usdg = { address: '0x0000000000000000000000000000000000000d01', symbol: 'USDG', decimals: 6 } as const;
const tech = { address: '0x0000000000000000000000000000000000000b01', symbol: 'TECH', decimals: 18 } as const;

const ok = (feeTo: 'lps' | 'seatHolder'): Extract<SwapQuote, { status: 'ok' }> => ({
  status: 'ok',
  quote: { amountIn: 100_000_000n, amountOut: 80n * 10n ** 15n, spotAmountOut: 81n * 10n ** 15n, tokenIn: usdg, tokenOut: tech, venue: 'referencePool' },
  feePips: 310,
  lpFeePips: feeTo === 'lps' ? 310 : 0,
  feeTo,
  feeAmount: 31_000n,
  feeToken: usdg,
  impactBps: 123n,
  thinLiquidity: true,
});

describe('ctaOf', () => {
  it('blocks a sale larger than the holdings and labels mint and redeem', () => {
    expect(ctaOf({ ...base, action: 'sell', short: 'TECH' })).toMatchObject({ disabled: true, reason: 'Not enough TECH' });
    expect(ctaOf({ ...base, action: 'mint' }).label).toBe('Mint');
    expect(ctaOf({ ...base, action: 'redeem', simulated: true }).label).toBe('Simulate redeem');
  });

  it('goes live only with a quote and a connected wallet on the fork chain', () => {
    expect(ctaOf(base)).toEqual({ label: 'Buy', reason: null, disabled: false });
    expect(ctaOf({ ...base, wallet: { kind: 'disconnected' } }).reason).toMatch(/top bar/);
    expect(ctaOf({ ...base, wallet: { ...connected, onForkChain: false } }).reason).toMatch(/Switch network/);
    expect(ctaOf({ ...base, wallet: { kind: 'unavailable' } }).reason).toBe('No wallet found');
  });

  it('simulates in demo without a wallet', () => {
    expect(ctaOf({ ...base, simulated: true, wallet: { kind: 'unavailable' } }).label).toBe('Simulate buy');
    expect(ctaOf({ ...base, action: 'sell', simulated: true }).label).toBe('Simulate sell');
  });

  it('stays disabled in preview, when frozen, and without an amount or quote', () => {
    expect(ctaOf({ ...base, capability: 'preview' })).toMatchObject({ disabled: true, reason: 'Coming soon' });
    expect(ctaOf({ ...base, capability: 'preview', simulated: true }).reason).toMatch(/^Demo data/);
    expect(ctaOf({ ...base, capability: 'preview', wallet: { kind: 'disconnected' } }).reason).toMatch(/top bar/);
    expect(ctaOf({ ...base, action: 'sell', frozen: true }).label).toBe('Sell paused');
    expect(ctaOf({ ...base, frozen: true, simulated: true })).toEqual({ disabled: true, label: 'Buy paused', reason: null });
    expect(ctaOf({ ...base, amountValid: false }).reason).toBe('Enter an amount');
    expect(ctaOf({ ...base, hasQuote: false }).reason).toBe('Waiting for a quote');
    expect(ctaOf({ ...base, hasQuote: false, liquidityShort: true })).toMatchObject({ disabled: true, reason: 'Try a smaller amount' });
  });
});

describe('quoteNoteOf', () => {
  it('asks for an amount, names a size the pool cannot fill, and offers a retry on a failed quote', () => {
    expect(quoteNoteOf(null, { status: 'idle' })).toBe('Enter an amount to see a quote');
    expect(quoteNoteOf(1n, { status: 'ready', quote: { status: 'blocked', reason: 'liquidity' } })).toBe('Not enough pool liquidity for this size. Try a smaller amount.');
    expect(quoteNoteOf(1n, { status: 'error' })).toBe('The quote could not be loaded. Try again.');
    expect(quoteNoteOf(1n, { status: 'loading' })).toBe('Fetching a quote');
  });
});

describe('quoteRowsOf', () => {
  it('formats the four rows with the calibrated fee and the seat recipient', () => {
    const rows = quoteRowsOf(ok('lps'), 79n * 10n ** 15n, { kind: 'graded', notch: 7, letter: 'C' });
    expect(rows.receive).toBe('0.08');
    expect(rows.fee).toEqual({ letter: 'C', percent: '0.031%', amount: '0.031 USDG', recipient: 'lps' });
    expect(rows.priceImpact).toBe('1.23% · thin liquidity');
    expect(rows.minReceived).toBe('0.079 TECH');
    expect(quoteRowsOf(ok('seatHolder'), 0n, { kind: 'ungraded' }).fee).toMatchObject({ letter: null, recipient: 'seatHolder' });
  });
});

describe('vsNavOf', () => {
  const nav = (usd: number) => BigInt(usd) * 10n ** 18n;
  const sell: Extract<SwapQuote, { status: 'ok' }> = {
    ...ok('lps'),
    quote: { ...ok('lps').quote, amountIn: 80n * 10n ** 15n, amountOut: 100_000_000n, tokenIn: tech, tokenOut: usdg },
  };

  it('shows a premium or a discount of the trade price per share against the basket value, on either side', () => {
    expect(vsNavOf(ok('lps'), 'buy', nav(1245))).toBe('0.4% above basket value');
    expect(vsNavOf(ok('lps'), 'buy', nav(1255))).toBe('0.4% below basket value');
    expect(vsNavOf(sell, 'sell', nav(1255))).toBe('0.4% below basket value');
    expect(vsNavOf(sell, 'sell', nav(1250))).toBe('At basket value');
  });

  it('hides when the basket value is unknown or zero', () => {
    expect(vsNavOf(ok('lps'), 'buy', null)).toBeNull();
    expect(vsNavOf(sell, 'sell', 0n)).toBeNull();
  });
});

describe('fillOf', () => {
  it('fills Half and Max with the exact balance share, parseable back', () => {
    expect(fillOf(1_234_567_891n, 1n, 6)).toBe('1234.567891');
    expect(fillOf(1_234_567_891n, 2n, 6)).toBe('617.283945');
    expect(fillOf(3n * 10n ** 17n, 2n, 18)).toBe('0.15');
    expect(fillOf(2n * 10n ** 18n, 1n, 18)).toBe('2');
    expect(fillOf(0n, 2n, 6)).toBe('0');
    expect(parseAmount(fillOf(10n ** 24n + 1n, 1n, 18), 18)).toBe(10n ** 24n + 1n);
  });
});

describe('sideOf', () => {
  it('preselects the side from the query and falls back to buy', () => {
    expect(sideOf('sell')).toBe('sell');
    expect(sideOf('buy')).toBe('buy');
    expect(sideOf(undefined)).toBe('buy');
    expect(sideOf(['sell', 'buy'])).toBe('buy');
    expect(sideOf('SELL')).toBe('buy');
  });
});

describe('freeze and swap status', () => {
  it('derives the pause reason from the first condition', () => {
    const frozen = { state: 'frozen', conditions: [{ code: 'paused', leg: 'TSLA' }] } as const;
    expect(isFrozen(frozen)).toBe(true);
    expect(freezeReasonOf(frozen)).toBe('TSLA is paused.');
    expect(isFrozen({ state: 'live' })).toBe(false);
    expect(freezeReasonOf({ state: 'live' })).toBeUndefined();
  });

  it('offers a grade refresh only when staleness can be the cause', () => {
    const risk = { grade: { kind: 'ungraded' }, feePips: 0, pending: null, gradeStale: false } as const;
    expect(refreshable({ ...risk, freeze: { state: 'cleared', cause: 'stale-grade' } })).toBe(true);
    expect(refreshable({ ...risk, freeze: { state: 'frozen', conditions: [{ code: 'paused', leg: 'TSLA' }] } })).toBe(false);
    expect(refreshable({ ...risk, gradeStale: true, freeze: { state: 'frozen', conditions: [{ code: 'stale-feed', leg: 'TSLA' }] } })).toBe(true);
  });

  it('maps swap outcomes onto the transaction status', () => {
    expect(swapStatusOf(null)).toBeNull();
    expect(swapStatusOf('signing')?.text).toBe('Confirm in your wallet');
    expect(swapStatusOf({ kind: 'simulated' })?.text).toMatch(/no funds moved/);
    expect(swapStatusOf({ kind: 'sent', hash: '0x01' })?.text).toBe('Waiting for the block');
    expect(swapStatusOf({ kind: 'rejected', error: { kind: 'reverted', reason: 'Too little received' } })).toMatchObject({ tone: 'bad', text: 'Too little received' });
  });
});

describe('heldTextOf', () => {
  const wad = (value: string) => parseAmount(value, 18) ?? 0n;
  const base = { balance: wad('25'), amountIn: wad('2'), amountOut: wad('0.5'), symbol: 'TECH' };

  it('states the read balance after a confirmed trade', () => {
    expect(heldTextOf({ ...base, side: 'buy', simulated: false })).toBe('You hold 25 TECH');
  });

  it('applies a simulated buy or sell to the demo book', () => {
    expect(heldTextOf({ ...base, side: 'buy', simulated: true })).toBe('You hold 25.5 TECH');
    expect(heldTextOf({ ...base, side: 'sell', simulated: true })).toBe('You hold 23 TECH');
    expect(heldTextOf({ ...base, side: 'sell', simulated: true, amountIn: wad('30') })).toBe('You hold 0 TECH');
  });
});
