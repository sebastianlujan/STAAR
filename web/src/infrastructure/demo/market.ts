import { normal, type Rng } from './prng';

export type DemoLeg = { symbol: string; anchor: number; beta: number; idioVol: number };
export type Prices = Readonly<Record<string, number>>;
export type DemoBasket = { symbol: string; legs: readonly DemoLeg[] };

export const MARKET_LEG: DemoLeg = { symbol: 'SPY', anchor: 600, beta: 1, idioVol: 0 };

const leg = (symbol: string, anchor: number, beta: number, idioVol: number): DemoLeg => ({ symbol, anchor, beta, idioVol });
const NVDA = leg('NVDA', 150, 1.6, 0.25);

// illustrative anchors and factor loadings, not market data; they spread the shelf from grade A to D
export const DEMO_BASKETS: readonly DemoBasket[] = [
  { symbol: 'TECH', legs: [leg('QQQ', 500, 1.1, 0.1), NVDA, leg('TSLA', 250, 1.7, 0.35)] },
  { symbol: 'MEGA', legs: [leg('AAPL', 230, 1, 0.15), leg('MSFT', 420, 1, 0.13), leg('AMZN', 200, 1.2, 0.18), leg('GOOGL', 170, 1.1, 0.18), leg('META', 600, 1.1, 0.16)] },
  { symbol: 'CHIPS', legs: [NVDA, leg('AMD', 150, 1.7, 0.4), leg('TSM', 190, 1.4, 0.3), leg('ASML', 750, 1.4, 0.3), leg('MU', 100, 1.8, 0.4)] },
  { symbol: 'BALLAST', legs: [leg('SGOV', 100, 0, 0.005), leg('SLV', 30, 0.3, 0.25)] },
  { symbol: 'MOONSHOT', legs: [leg('IONQ', 40, 2.2, 1), leg('RGTI', 15, 2.4, 1.2), leg('RKLB', 25, 2, 0.8), leg('MSTR', 350, 2.4, 0.6), leg('COIN', 250, 2.2, 0.55)] },
];
// the scenario simulator drives the lead basket; the others follow through the shared market factor
export const LEAD = DEMO_BASKETS[0] as DemoBasket;
export const ALL_LEGS: readonly DemoLeg[] = [MARKET_LEG, ...new Map(DEMO_BASKETS.flatMap((b) => b.legs).map((l) => [l.symbol, l])).values()];

const TRADING_SECONDS_PER_YEAR = 252 * 6.5 * 3600;
const TICK_YEARS = 1 / TRADING_SECONDS_PER_YEAR;

function factorsOf(legs: readonly DemoLeg[]) {
  const total = legs.reduce((sum, l) => sum + l.anchor, 0);
  const weights = legs.map((l) => l.anchor / total);
  return {
    beta: legs.reduce((sum, l, i) => sum + (weights[i] ?? 0) * l.beta, 0),
    idioVariance: legs.reduce((sum, l, i) => sum + ((weights[i] ?? 0) * l.idioVol) ** 2, 0),
  };
}
const lead = factorsOf(LEAD.legs);

export const anchorPrices: Prices = Object.fromEntries(ALL_LEGS.map((l) => [l.symbol, l.anchor]));

export const basketVolOf = (marketVol: number, legs: readonly DemoLeg[] = LEAD.legs): number => {
  const { beta, idioVariance } = factorsOf(legs);
  return Math.sqrt((beta * marketVol) ** 2 + idioVariance);
};

// shortcut: idiosyncratic vol is fixed, so a basket vol below it clamps the market vol at 0
export const marketVolFor = (basketVol: number): number =>
  Math.sqrt(Math.max(basketVol ** 2 - lead.idioVariance, 0)) / lead.beta;

export const basketVolFor = (basket: DemoBasket, leadVol: number): number =>
  basket === LEAD ? leadVol : basketVolOf(marketVolFor(leadVol), basket.legs);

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
