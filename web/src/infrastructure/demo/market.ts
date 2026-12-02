import { normal, type Rng } from './prng';

export type DemoLeg = { symbol: string; anchor: number; beta: number; idioVol: number };
export type Prices = Readonly<Record<string, number>>;

export const MARKET_LEG: DemoLeg = { symbol: 'SPY', anchor: 600, beta: 1, idioVol: 0 };
export const BASKET_LEGS: readonly DemoLeg[] = [
  { symbol: 'QQQ', anchor: 500, beta: 1.1, idioVol: 0.1 },
  { symbol: 'NVDA', anchor: 150, beta: 1.6, idioVol: 0.25 },
  { symbol: 'TSLA', anchor: 250, beta: 1.7, idioVol: 0.35 },
];
export const ALL_LEGS: readonly DemoLeg[] = [MARKET_LEG, ...BASKET_LEGS];

const TRADING_SECONDS_PER_YEAR = 252 * 6.5 * 3600;
const TICK_YEARS = 1 / TRADING_SECONDS_PER_YEAR;

const total = BASKET_LEGS.reduce((sum, l) => sum + l.anchor, 0);
const weights = BASKET_LEGS.map((l) => l.anchor / total);
const basketBeta = BASKET_LEGS.reduce((sum, l, i) => sum + (weights[i] ?? 0) * l.beta, 0);
const idioVariance = BASKET_LEGS.reduce((sum, l, i) => sum + ((weights[i] ?? 0) * l.idioVol) ** 2, 0);

export const anchorPrices: Prices = Object.fromEntries(ALL_LEGS.map((l) => [l.symbol, l.anchor]));

export const basketVolOf = (marketVol: number): number => Math.sqrt((basketBeta * marketVol) ** 2 + idioVariance);

// shortcut: idiosyncratic vol is fixed, so a basket vol below it clamps the market vol at 0
export const marketVolFor = (basketVol: number): number =>
  Math.sqrt(Math.max(basketVol ** 2 - idioVariance, 0)) / basketBeta;

export function stepPrices(prices: Prices, rng: Rng, basketVol: number, open: boolean): Prices {
  if (!open) return prices;
  const sqrtDt = Math.sqrt(TICK_YEARS);
  const marketReturn = marketVolFor(basketVol) * sqrtDt * normal(rng);
  return Object.fromEntries(
    ALL_LEGS.map((l) => [
      l.symbol,
      (prices[l.symbol] ?? l.anchor) * Math.exp(l.beta * marketReturn + l.idioVol * sqrtDt * normal(rng)),
    ]),
  );
}
