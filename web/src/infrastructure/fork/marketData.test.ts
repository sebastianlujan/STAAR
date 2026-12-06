import { encodeFunctionData } from 'viem';
import { describe, expect, it } from 'vitest';
import { BASKET as FAKE_BASKET, createFakeMarketData } from '../../application/testing/fakes';
import { agoText } from '../../domain/time';
import { WAD } from '../../domain/wad';
import { feedAbi } from './abi';
import type { BlockTicker } from './blockTicker';
import { createForkClient } from './client';
import { createForkMarketData } from './marketData';
import { createRoundCache } from './rounds';
import { createForkSnapshot } from './snapshot';
import { marketDataContract } from './testing/portContracts';
import { BASKET, FACTORY, HOOK, MARKET_FEED, ORACLE, createWorldChain } from './testing/world';

const ticker: BlockTicker = { onBlock: () => () => undefined, watchHealth: () => () => undefined };
const config = { factory: FACTORY, marketFeed: MARKET_FEED };
const ROUND_SELECTOR = encodeFunctionData({ abi: feedAbi, functionName: 'getRoundData', args: [0n] }).slice(2, 10);

function build() {
  const chain = createWorldChain();
  const client = createForkClient(chain.transport);
  const snapshot = createForkSnapshot({ client, hook: HOOK, oracle: ORACLE });
  return {
    client,
    requests: chain.requests,
    marketData: createForkMarketData({ client, config, snapshot, ticker, rounds: createRoundCache() }),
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

  it('reuses walked rounds for a repeated range and reports a partial chart while walking', async () => {
    const { marketData, requests } = build();
    const partials: number[] = [];
    const first = await marketData.history(BASKET, '1D', { onProgress: (p) => partials.push(p.points.length) });
    expect(partials.length).toBeGreaterThan(0);
    expect(partials.every((n) => n > 0)).toBe(true);
    const roundReads = () => requests.filter((r) => JSON.stringify(r.params).includes(ROUND_SELECTOR)).length;
    const walked = roundReads();
    expect(walked).toBeGreaterThan(0);
    const again = await marketData.history(BASKET, '1D');
    expect(again.points).toEqual(first.points);
    expect(roundReads()).toBe(walked);
  });

  it('serves per-leg history from the rounds the NAV history already walked', async () => {
    const { marketData, requests } = build();
    const nav = await marketData.history(BASKET, '1D');
    const roundReads = () => requests.filter((r) => JSON.stringify(r.params).includes(ROUND_SELECTOR)).length;
    const walked = roundReads();
    const legs = await marketData.legHistory(BASKET, '1D');
    expect(legs.length).toBeGreaterThan(0);
    expect(legs.every((l) => l.points.length > 0)).toBe(true);
    expect(roundReads()).toBe(walked);
    expect(nav.points.length).toBeGreaterThan(0);
  });

  it('walks the configured market feed for the benchmark, through the same round cache', async () => {
    const { marketData, requests } = build();
    const rounds = await marketData.marketHistory('1D');
    expect(rounds.length).toBeGreaterThan(1);
    expect(rounds.every((r) => r.priceWad === 600n * WAD)).toBe(true);
    const roundReads = () => requests.filter((r) => JSON.stringify(r.params).includes(ROUND_SELECTOR)).length;
    const walked = roundReads();
    expect(await marketData.marketHistory('1D')).toEqual(rounds);
    expect(roundReads()).toBe(walked);
  });

  it('has no benchmark when the config names no market feed', async () => {
    const chain = createWorldChain();
    const client = createForkClient(chain.transport);
    const snapshot = createForkSnapshot({ client, hook: HOOK, oracle: ORACLE });
    const port = createForkMarketData({ client, config: { factory: FACTORY }, snapshot, ticker, rounds: createRoundCache() });
    expect(port.capability('benchmark')).toBe('unavailable');
    expect(await port.marketHistory('1D')).toEqual([]);
    expect(build().marketData.capability('benchmark')).toBe('live');
  });

  it('cancels a history walk', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(build().marketData.history(BASKET, '1D', { signal: controller.signal })).rejects.toThrow();
  });

  it('offers the shelf only with a factory', () => {
    const { client, marketData } = build();
    const snapshot = createForkSnapshot({ client, hook: HOOK, oracle: ORACLE });
    expect(marketData.capability('shelf')).toBe('preview');
    expect(createForkMarketData({ client, snapshot, ticker, rounds: createRoundCache(), config: { factory: '0x0000000000000000000000000000000000000000' } }).capability('shelf')).toBe('unavailable');
  });
});
