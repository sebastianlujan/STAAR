import { describe, expect, it } from 'vitest';
import { BASKET, USDG } from '../../../application/testing/fakes';
import { WAD } from '../../../domain/wad';
import type { DataSource } from '../../composition';
import type { Portfolio } from '../../../application/use-cases/listPortfolio';
import { capitalOf, collectRowsOf, holdingRowOf, isEmptyPortfolio, maskFigures, viewerOf } from './portfolioView';

const SPY = { address: '0x0000000000000000000000000000000000000a01', symbol: 'SPY', decimals: 18 } as const;

const fork: DataSource = { kind: 'fork', chainId: 1, chainName: 'Fork', watchHealth: () => () => undefined };
const demo: DataSource = { kind: 'demo', reason: 'config-unavailable', seed: 1 };
const ME = '0x00000000000000000000000000000000000000a1';

describe('viewerOf', () => {
  it('reads the demo book on the demo source, wallet or not', () => {
    expect(viewerOf(demo, { kind: 'unavailable' }).kind).toBe('demo');
  });

  it('asks to connect until a wallet is on the fork chain', () => {
    expect(viewerOf(fork, { kind: 'disconnected' })).toEqual({ kind: 'connect' });
    expect(viewerOf(fork, { kind: 'connected', address: ME, onForkChain: false })).toEqual({ kind: 'connect' });
    expect(viewerOf(fork, { kind: 'connected', address: ME, onForkChain: true })).toEqual({ kind: 'wallet', owner: ME });
  });
});

describe('holdingRowOf', () => {
  it('formats the balance, the spot value and both trade links', () => {
    const row = holdingRowOf({ basket: BASKET, symbol: 'TECH', balance: 25n * WAD + WAD / 2n, value: { amount: 22_500_123_456n, token: USDG } });
    expect(row).toEqual({
      key: BASKET,
      symbol: 'TECH',
      balance: '25.5 TECH',
      value: '≈ 22,500.12 USDG at the pool price',
      buyHref: `/app/b/${BASKET}?side=buy`,
      sellHref: `/app/b/${BASKET}?side=sell`,
    });
  });

  it('says so when there is no price', () => {
    expect(holdingRowOf({ basket: BASKET, symbol: 'TECH', balance: WAD, value: null }).value).toBe('No pool price right now');
  });
});

const nothing: Portfolio = { holdings: [], positions: [], owed: [], refund: null, feeClaims: [] };

describe('collectRowsOf', () => {
  it('turns owed legs, the refund and fee claims into one action each', () => {
    const rows = collectRowsOf({ ...nothing, owed: [{ basket: BASKET, symbol: 'TECH', token: SPY, amount: WAD / 4n }], refund: { token: USDG, amount: 12_500_000n }, feeClaims: [{ token: USDG, amount: 3_000_000n }] });
    expect(rows.map(({ action, write }) => [action, write])).toEqual([
      ['Claim 0.25 SPY', { kind: 'owed', basket: BASKET, token: SPY.address }],
      ['Withdraw 12.5 USDG', { kind: 'refund' }],
      ['Claim 3 USDG', { kind: 'fee', token: USDG.address, amount: 3_000_000n }],
    ]);
  });
});

describe('isEmptyPortfolio', () => {
  it('is empty only with nothing held and nothing to collect', () => {
    expect(isEmptyPortfolio(nothing)).toBe(true);
    expect(isEmptyPortfolio({ ...nothing, positions: [{ basket: BASKET, symbol: 'TECH', tick: 0, positions: [] }] })).toBe(false);
    expect(isEmptyPortfolio({ ...nothing, refund: { token: USDG, amount: 1n } })).toBe(false);
  });
});

describe('maskFigures', () => {
  it('hides every figure and keeps the words and symbols', () => {
    expect(maskFigures('≈ 1,234.56 USDG at the pool price')).toBe('≈ ••• USDG at the pool price');
    expect(maskFigures('Claim 0.5 SPY')).toBe('Claim ••• SPY');
    expect(maskFigures('1.2K')).toBe('•••');
  });

  it('leaves text without figures untouched', () => {
    expect(maskFigures('No pool price right now')).toBe('No pool price right now');
  });
});

describe('capitalOf', () => {
  const book: Portfolio = { holdings: [], positions: [], owed: [], refund: null, feeClaims: [] };

  it('sums quote-token balances and splits the band, leaving stock claims out', () => {
    const capital = capitalOf({
      ...book,
      holdings: [{ basket: BASKET, symbol: 'TECH', balance: WAD, value: { amount: 300n * 10n ** BigInt(USDG.decimals), token: USDG } }],
      refund: { token: USDG, amount: 100n * 10n ** BigInt(USDG.decimals) },
      feeClaims: [{ token: SPY, amount: WAD }],
    });
    expect(capital.total).toBe(`400 ${USDG.symbol}`);
    expect(capital.parts.map((p) => [p.label, p.share])).toEqual([['Basket holdings', 75], ['Outbid refund', 25]]);
    expect(capital.note).toContain('Known');
  });


  it('includes cash and pending escrow once without treating escrow as earnings', () => {
    const capital = capitalOf({ ...book, cash: [{ token: USDG, amount: 40_000_000n }], escrow: [{ token: USDG, amount: 5_000_000n }] });
    expect(capital.total).toBe('45 USDG');
    expect(capital.parts.map((part) => [part.label, part.amount])).toEqual([['Cash', '40 USDG'], ['Bid escrow', '5 USDG']]);
    expect(isEmptyPortfolio({ ...book, cash: [{ token: USDG, amount: 1n }] })).toBe(false);
  });

  it('says Unknown when nothing has a read price', () => {
    expect(capitalOf(book).total).toBe('Unknown');
  });

  it('includes verified LP principal without counting unavailable accrued fees', () => {
    const capital = capitalOf({ ...book, cash: [{ token: USDG, amount: 40_000_000n }], positions: [{ basket: BASKET, symbol: 'TECH', tick: 0, positions: [], principal: { token: USDG, amount: 20_000_000n } }] });
    expect(capital.total).toBe('60 USDG');
    expect(capital.parts.map((part) => [part.label, part.amount])).toEqual([['Cash', '40 USDG'], ['LP positions', '20 USDG']]);
    expect(capital.note).toContain('fees are unavailable and excluded');
  });
});
