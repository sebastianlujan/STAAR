import type { LegRisk } from '../../application/ports/risk';
import { priceToWad } from '../../domain/nav';
import type { Address, FeeSchedule, Notch, Seconds, Wad } from '../../domain/types';
import { feedAbi, hookAbi, oracleAbi, tokenAbi, vaultAbi } from './abi';
import { lower, orNull, type ForkClient } from './client';

export type ForkLeg = LegRisk & { feed: Address | null; priceWad: Wad | null };
export type BasketRead = {
  basket: Address;
  block: bigint;
  now: Seconds;
  onchain: { notch: Notch; frozen: boolean };
  sigma: { sigma: Wad; beta: bigint } | null;
  marketVariance: Wad;
  marketSamples: number;
  lastDay: number;
  fees: FeeSchedule;
  legs: readonly ForkLeg[];
};
export type SnapshotDeps = { client: ForkClient; hook: Address; oracle: Address };
export type ForkSnapshot = { read(basket: Address): Promise<BasketRead> };

type LegStatic = { token: Address; units: bigint; symbol: string; feed: Address | null; feedDecimals: number };

const NOTCHES = 12;
const ZERO = /^0x0{40}$/;

export function notchOf(value: number): Notch {
  if (!Number.isInteger(value) || value < 0 || value >= NOTCHES) throw new RangeError(`notch ${value} is out of range`);
  return value as Notch;
}

export function createForkSnapshot({ client, hook, oracle }: SnapshotDeps): ForkSnapshot {
  const statics = new Map<Address, Promise<readonly LegStatic[]>>();

  async function legsOf(basket: Address, blockNumber: bigint): Promise<readonly LegStatic[]> {
    const [tokens, units] = await client.readContract({ address: basket, abi: vaultAbi, functionName: 'legs', blockNumber });
    return Promise.all(
      tokens.map(async (token, i) => {
        const [symbol, feed] = await Promise.all([
          orNull(client.readContract({ address: token, abi: tokenAbi, functionName: 'symbol', blockNumber })),
          client.readContract({ address: oracle, abi: oracleAbi, functionName: 'feedOf', args: [token], blockNumber }),
        ]);
        const feedDecimals = ZERO.test(feed) ? 0 : await client.readContract({ address: feed, abi: feedAbi, functionName: 'decimals', blockNumber });
        return { token: lower(token), units: units[i] ?? 0n, symbol: symbol ?? `${token.slice(0, 6)}...${token.slice(-4)}`, feed: ZERO.test(feed) ? null : lower(feed), feedDecimals };
      }),
    );
  }

  async function legRisk(leg: LegStatic, blockNumber: bigint): Promise<ForkLeg> {
    const flag = (functionName: 'paused' | 'oraclePaused') => orNull(client.readContract({ address: leg.token, abi: tokenAbi, functionName, blockNumber }));
    const [moments, paused, oraclePaused, state, round] = await Promise.all([
      client.readContract({ address: oracle, abi: oracleAbi, functionName: 'moments', args: [leg.token], blockNumber }),
      flag('paused'),
      flag('oraclePaused'),
      leg.feed === null ? null : client.readContract({ address: oracle, abi: oracleAbi, functionName: 'assetState', args: [leg.feed], blockNumber }),
      leg.feed === null ? null : orNull(client.readContract({ address: leg.feed, abi: feedAbi, functionName: 'latestRoundData', blockNumber })),
    ]);
    return {
      token: leg.token,
      symbol: leg.symbol,
      units: leg.units,
      feed: leg.feed,
      samples: state?.samples ?? 0,
      lastPrice: state === null ? 0n : BigInt(state.lastPrice),
      beta: moments[1],
      idio: moments[2],
      paused,
      oraclePaused,
      updatedAt: round === null ? null : Number(round[3]),
      priceWad: round === null ? null : priceToWad(round[1], leg.feedDecimals),
    };
  }

  return {
    async read(basket) {
      const { number: blockNumber, timestamp } = await client.getBlock({ blockTag: 'latest' });
      const at = { blockNumber };
      const cached = statics.get(basket) ?? legsOf(basket, blockNumber);
      statics.set(basket, cached);
      cached.catch(() => statics.delete(basket));
      const [risk, sigma, marketVariance, market, lastDay, fees, legs] = await Promise.all([
        client.readContract({ address: oracle, abi: oracleAbi, functionName: 'riskOf', args: [basket], ...at }),
        orNull(client.readContract({ address: oracle, abi: oracleAbi, functionName: 'basketSigma', args: [basket], ...at })),
        client.readContract({ address: oracle, abi: oracleAbi, functionName: 'marketVariance', ...at }),
        client.readContract({ address: oracle, abi: oracleAbi, functionName: 'marketState', ...at }),
        client.readContract({ address: oracle, abi: oracleAbi, functionName: 'lastDay', ...at }),
        Promise.all(Array.from({ length: NOTCHES }, (_, n) => client.readContract({ address: hook, abi: hookAbi, functionName: 'feeByNotch', args: [n], ...at }))),
        cached.then((list) => Promise.all(list.map((leg) => legRisk(leg, blockNumber)))),
      ]);
      return {
        basket,
        block: blockNumber,
        now: Number(timestamp),
        onchain: { notch: notchOf(risk[0]), frozen: risk[1] },
        sigma: sigma === null ? null : { sigma: sigma[0], beta: sigma[1] },
        marketVariance,
        marketSamples: market.samples,
        lastDay,
        fees,
        legs,
      };
    },
  };
}
