import { describe, expect, it } from 'vitest';
import { BASKET as FAKE_BASKET, createFakeMarketData } from '../../application/testing/fakes';
import { agoText } from '../../domain/time';
import { WAD } from '../../domain/wad';
import type { BlockTicker } from './blockTicker';
import { createForkClient } from './client';
import { createForkMarketData } from './marketData';
import { createForkSnapshot } from './snapshot';
import { marketDataContract } from './testing/portContracts';
import { BASKET, FACTORY, HOOK, ORACLE, createWorldChain } from './testing/world';

const ticker: BlockTicker = { onBlock: () => () => undefined, watchHealth: () => () => undefined };
const config = { factory: FACTORY };

function build() {
  const chain = createWorldChain();
  const client = createForkClient(chain.transport);
  const snapshot = createForkSnapshot({ client, hook: HOOK, oracle: ORACLE });
  return {
    client,
    requests: chain.requests,
    marketData: createForkMarketData({ client, config, snapshot, ticker }),
  };
}

marketDataContract('fake', createFakeMarketData, FAKE_BASKET);
marketDataContract('fork', () => build().marketData, BASKET);

describe('fork market data', () => {
  it('prices the basket from the feeds and reports each feed age', async () => {
    const nav = await build().marketData.readNav(BASKET);
    expect(nav.navWad).toBe(800n * WAD);
    expect(agoText(nav.now - (nav.legs[0]?.updatedAt ?? 0))).toBe('15 min ago');
  });

  it('lists the factory baskets with their legs', async () => {
    const [basket] = await build().marketData.listBaskets();
    expect(basket).toMatchObject({ address: BASKET, symbol: 'TECH' });
    expect(basket?.legs.map((l) => l.token.symbol)).toEqual(['SPY', 'NVDA']);
  });

  it('builds a step history that ends at the live NAV and marks a cut walk', async () => {
    const history = await build().marketData.history(BASKET, '1D');
    expect(history).toMatchObject({ step: true, truncated: true });
    expect(history.points.at(-1)?.navWad).toBe(800n * WAD);
    expect(history.points).toHaveLength(11);
  });

  it('offers the shelf only with a factory', () => {
    const { client, marketData } = build();
    const snapshot = createForkSnapshot({ client, hook: HOOK, oracle: ORACLE });
    expect(marketData.capability('shelf')).toBe('preview');
    expect(createForkMarketData({ client, snapshot, ticker, config: { factory: '0x0000000000000000000000000000000000000000' } }).capability('shelf')).toBe('unavailable');
  });
});
