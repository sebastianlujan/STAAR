import { RANGE_SECONDS, type History, type HistoryOptions, type HistoryRange, type LegSeries, type MarketDataPort, type NavSnapshot } from '../../application/ports/marketData';
import { navOf, navSeries, type LegHistory } from '../../domain/nav';
import { isMarketOpen } from '../../domain/time';
import type { Address, BasketRef, LegRef } from '../../domain/types';
import type { ForkConfig } from '../config';
import { factoryAbi, oracleAbi, vaultAbi } from './abi';
import type { BlockTicker } from './blockTicker';
import type { ForkClient } from './client';
import { walkRounds, type RoundCache, type RoundWalk } from './rounds';
import type { ForkSnapshot } from './snapshot';
import { createTokenReader } from './token';
import { watchOnBlock } from './watch';

export type MarketDeps = { client: ForkClient; config: Pick<ForkConfig, 'factory' | 'oracle'>; snapshot: ForkSnapshot; ticker: BlockTicker; rounds: RoundCache };

const ZERO = /^0x0{40}$/;
// a cold round costs the node ~0.08 s, so long ranges sample a power-of-two grid; grids nest, so ranges share rounds
const STRIDE: Record<HistoryRange, number> = { '1D': 1, '1W': 4, '1M': 16, '3M': 32, '1Y': 64, ALL: 128 };

export function createForkMarketData({ client, config, snapshot, ticker, rounds }: MarketDeps): MarketDataPort {
  const tokenOf = createTokenReader(client);

  async function basketOf(address: Address): Promise<BasketRef> {
    const [token, [tokens, units]] = await Promise.all([tokenOf(address), client.readContract({ address, abi: vaultAbi, functionName: 'legs' })]);
    const legs: LegRef[] = await Promise.all(tokens.map(async (leg, i) => ({ token: await tokenOf(leg), units: units[i] ?? 0n })));
    return { address: token.address, symbol: token.symbol, legs };
  }

  async function readNav(basket: Address): Promise<NavSnapshot> {
    const read = await snapshot.read(basket);
    const priced = read.legs.flatMap((leg) => (leg.priceWad === null ? [] : [{ units: leg.units, priceWad: leg.priceWad }]));
    return {
      basket,
      block: read.block,
      now: read.now,
      navWad: priced.length === read.legs.length ? navOf(priced) : null,
      legs: read.legs.map((leg) => ({ symbol: leg.symbol, priceWad: leg.priceWad, updatedAt: leg.updatedAt })),
      marketOpen: isMarketOpen(read.now),
    };
  }

  async function history(basket: Address, range: HistoryRange, { signal, onProgress }: HistoryOptions = {}): Promise<History> {
    const read = await snapshot.read(basket);
    const from = read.now - RANGE_SECONDS[range];
    const partial: (RoundWalk | null)[] = read.legs.map(() => null);
    const legsOf = (walks: readonly (RoundWalk | null)[]): LegHistory[] => read.legs.map((leg, i) => ({ units: leg.units, rounds: walks[i]?.rounds ?? [] }));

    function report(): void {
      const opened = partial.flatMap((w) => (w === null || w.rounds[0] === undefined ? [] : [w.rounds[0].t]));
      if (opened.length < read.legs.filter((l) => l.feed !== null).length) return;
      const startsAt = Math.max(from, ...opened);
      onProgress?.({ points: navSeries(legsOf(partial), startsAt, read.now), startsAt, truncated: true, step: true });
    }

    const walks = await Promise.all(
      read.legs.map((leg, i) =>
        leg.feed === null
          ? null
          : walkRounds({
              client, feed: leg.feed, from, blockNumber: read.block, cache: rounds, signal, stride: STRIDE[range],
              onProgress: (walk) => {
                partial[i] = walk;
                report();
              },
            }),
      ),
    );
    return { points: navSeries(legsOf(walks), from, read.now), startsAt: from, truncated: walks.some((w) => w === null || w.truncated), step: true };
  }

  async function legHistory(basket: Address, range: HistoryRange, { signal }: Pick<HistoryOptions, 'signal'> = {}): Promise<LegSeries[]> {
    const read = await snapshot.read(basket);
    const from = read.now - RANGE_SECONDS[range];
    // same blocks and stride as history(), so the round cache serves every read
    return Promise.all(
      read.legs.map(async (leg) => {
        if (leg.feed === null) return { symbol: leg.symbol, points: [] };
        const walk = await walkRounds({ client, feed: leg.feed, from, blockNumber: read.block, cache: rounds, signal, stride: STRIDE[range] });
        return { symbol: leg.symbol, points: walk.rounds };
      }),
    );
  }

  let marketFeed: Promise<Address> | undefined;
  async function marketHistory(range: HistoryRange, { signal }: Pick<HistoryOptions, 'signal'> = {}): Promise<LegSeries['points']> {
    marketFeed ??= client.readContract({ address: config.oracle, abi: oracleAbi, functionName: 'MARKET_FEED' }).catch((error: unknown) => {
      marketFeed = undefined;
      throw error;
    });
    const [feed, block] = await Promise.all([marketFeed, client.getBlock({ blockTag: 'latest' })]);
    const from = Number(block.timestamp) - RANGE_SECONDS[range];
    return (await walkRounds({ client, feed, from, blockNumber: block.number, cache: rounds, signal, stride: STRIDE[range] })).rounds;
  }

  return {
    capability: (feature) => (feature === 'shelf' ? (ZERO.test(config.factory) ? 'unavailable' : 'preview') : 'live'),
    async listBaskets() {
      const count = await client.readContract({ address: config.factory, abi: factoryAbi, functionName: 'basketCount' });
      const addresses = await Promise.all(Array.from({ length: Number(count) }, (_, i) => client.readContract({ address: config.factory, abi: factoryAbi, functionName: 'basketAt', args: [BigInt(i)] })));
      return Promise.all(addresses.map(basketOf));
    },
    readNav,
    watchNav: (basket) => watchOnBlock(ticker, () => readNav(basket)),
    history,
    legHistory,
    marketHistory,
  };
}
