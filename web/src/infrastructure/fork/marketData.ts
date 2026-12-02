import { RANGE_SECONDS, type History, type MarketDataPort, type NavSnapshot } from '../../application/ports/marketData';
import { navOf, navSeries, type LegHistory } from '../../domain/nav';
import { isMarketOpen } from '../../domain/time';
import type { Address, BasketRef, LegRef, TokenRef } from '../../domain/types';
import type { ForkConfig } from '../config';
import { factoryAbi, tokenAbi, vaultAbi } from './abi';
import type { BlockTicker } from './blockTicker';
import { lower, orNull, type ForkClient } from './client';
import { walkRounds } from './rounds';
import type { ForkSnapshot } from './snapshot';
import { watchOnBlock } from './watch';

export type MarketDeps = { client: ForkClient; config: Pick<ForkConfig, 'factory'>; snapshot: ForkSnapshot; ticker: BlockTicker };

const ZERO = /^0x0{40}$/;

export function createForkMarketData({ client, config, snapshot, ticker }: MarketDeps): MarketDataPort {
  async function tokenOf(address: Address): Promise<TokenRef> {
    const [symbol, decimals] = await Promise.all([
      orNull(client.readContract({ address, abi: tokenAbi, functionName: 'symbol' })),
      client.readContract({ address, abi: tokenAbi, functionName: 'decimals' }),
    ]);
    return { address: lower(address), symbol: symbol ?? address.slice(0, 6), decimals };
  }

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

  async function history(basket: Address, range: keyof typeof RANGE_SECONDS): Promise<History> {
    const read = await snapshot.read(basket);
    const from = read.now - RANGE_SECONDS[range];
    const walks = await Promise.all(
      read.legs.map((leg) => (leg.feed === null ? null : walkRounds({ client, feed: leg.feed, from, blockNumber: read.block }))),
    );
    const legs: LegHistory[] = read.legs.map((leg, i) => ({ units: leg.units, rounds: walks[i]?.rounds ?? [] }));
    return { points: navSeries(legs, from, read.now), startsAt: from, truncated: walks.some((w) => w === null || w.truncated), step: true };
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
    history: (basket, range) => history(basket, range),
  };
}
