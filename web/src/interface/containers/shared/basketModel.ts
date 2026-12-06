import frontierData from '../../../infrastructure/model/frontier-data.json';
import assetData from '../../../infrastructure/model/asset-history.json';

export type ModelPoint = { weights: readonly number[]; expectedReturn: number; volatility: number };
export type Peer = ModelPoint & { symbol: string };
export type Comparison = ModelPoint & { sameExpectedReturn: boolean };
export type Selection = { kind: 'mix'; index: number } | { kind: 'peer'; symbol: string } | { kind: 'match' };

export const MODEL = {
  symbols: frontierData.symbols as readonly string[],
  frontier: frontierData.frontier as readonly ModelPoint[],
  peers: frontierData.peers as readonly Peer[],
  comparisons: frontierData.comparisons as Readonly<Record<string, Comparison | undefined>>,
};
export const LAST_MIX = MODEL.frontier.length - 1;

export const peerOf = (symbol: string): Peer | undefined => MODEL.peers.find((p) => p.symbol === symbol);

// the solved mix whose expected return sits closest to the basket's own, as the prototype opens on
export function nearestMix(symbol: string): number {
  const reference = peerOf(symbol);
  if (!reference) return 15;
  return MODEL.frontier.reduce((best, p, i) => (Math.abs(p.expectedReturn - reference.expectedReturn) < Math.abs((MODEL.frontier[best]?.expectedReturn ?? 0) - reference.expectedReturn) ? i : best), 0);
}

export const clampMix = (index: number) => Math.max(0, Math.min(LAST_MIX, index));

export function selectedPoint(selection: Selection, symbol: string): ModelPoint {
  if (selection.kind === 'peer') return peerOf(selection.symbol) ?? MODEL.frontier[0]!;
  if (selection.kind === 'match') return MODEL.comparisons[symbol] ?? MODEL.frontier[0]!;
  return MODEL.frontier[clampMix(selection.index)]!;
}

export type AssetStats = { symbol: string; name: string; description: string; exampleValueUsd: number | null; change: number; volatility: number; values: readonly number[]; dates: readonly [string, string] };
// what the asset drawer charts: the fixture in demo, the oracle's leg prices on live data
export type AssetHistory = { value: number | null; change: number; volatility: number | null; values: readonly number[]; dates: readonly [string, string] };

const ASSETS = new Map(assetData.assets.map((a) => [a.symbol, a]));
export const ASSET_LABEL = assetData.label;
const YEAR_S = 31_536_000;

// sample standard deviation of log returns, annualized by the number of steps in a year
export function volatilityOf(values: readonly number[], perYear: number): number {
  const returns = values.slice(1).map((v, i) => Math.log(v / values[i]!));
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance * perYear);
}

// 1M = last 22 points; volatility = the last 252 daily log returns, annualized by sqrt(252)
export function assetStats(symbol: string): AssetStats | null {
  const asset = ASSETS.get(symbol);
  const history = asset?.history ?? [];
  if (!asset || history.length < 23) return null;
  const values = history.slice(-22);
  const dates = assetData.dates.slice(-22);
  return {
    symbol,
    name: asset.name,
    description: asset.description,
    exampleValueUsd: asset.exampleValueUsd,
    change: (values.at(-1)! / values[0]! - 1) * 100,
    volatility: volatilityOf(history, 252),
    values,
    dates: [dates[0] ?? '', dates.at(-1) ?? ''],
  };
}

// live leg prices: volatility needs at least 252 points and is annualized by their observed spacing
export function liveAssetHistory(points: readonly { time: number; usd: number }[]): AssetHistory | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 2 || first.usd <= 0) return null;
  const step = (last.time - first.time) / (points.length - 1);
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
  const values = points.map((p) => p.usd);
  return { value: last.usd, change: (last.usd / first.usd - 1) * 100, volatility: points.length >= 252 && step > 0 && values.every((v) => v > 0) ? volatilityOf(values, YEAR_S / step) : null, values, dates: [day(first.time), day(last.time)] };
}
