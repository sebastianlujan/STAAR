import { describe, expect, it } from 'vitest';
import { BASKET, USDG } from '../../application/testing/fakes';
import { WAD } from '../../domain/wad';
import type { DataSource } from '../composition';
import { holdingRowOf, isEmptyPortfolio, viewerOf } from './portfolioView';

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

describe('isEmptyPortfolio', () => {
  it('is empty only with no holdings and no positions', () => {
    expect(isEmptyPortfolio({ holdings: [], positions: [] })).toBe(true);
    expect(isEmptyPortfolio({ holdings: [], positions: [{ basket: BASKET, symbol: 'TECH', tick: 0, positions: [] }] })).toBe(false);
  });
});
