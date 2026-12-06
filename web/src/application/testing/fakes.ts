import { calibratedFeeSchedule } from '../../domain/fee';
import { initialScenario, type ScenarioState } from '../../domain/scenario';
import { WAD } from '../../domain/wad';
import type { Address, BasketRef, TokenRef } from '../../domain/types';
import type { ListedAsset } from '../../domain/create';
import type { Capability, TxResult, Watch } from '../ports/capability';
import type { FactoryPort } from '../ports/factory';
import type { History, MarketDataPort, MarketFeature, NavSnapshot } from '../ports/marketData';
import type { PoolPort, PoolSnapshot } from '../ports/pool';
import type { Ports } from '../ports/ports';
import type { RiskFeature, RiskPort, RiskSnapshot } from '../ports/risk';
import type { ScenarioEvent, ScenarioPort } from '../ports/scenario';
import type { SeatAccount, SeatFeature, SeatPort, SeatSnapshot } from '../ports/seat';
import type { ShortMarketPort } from '../ports/shortMarket';
import type { PoolQuote, TradePort } from '../ports/trade';

export type Channel<T> = { get(): T; set(value: T): void; watch: Watch<T> };
export type Capabilities<F extends string> = Partial<Record<F, Capability>>;

export const BASKET: Address = '0x0000000000000000000000000000000000000b01';
export const USDG: TokenRef = { address: '0x0000000000000000000000000000000000000d01', symbol: 'USDG', decimals: 6 };
export const BASKET_REF: BasketRef = { address: BASKET, symbol: 'TECH', legs: [] };
export const NOW = 1_796_212_800;

export const channel = <T>(initial: T): Channel<T> => {
  let value = initial;
  const subscribers = new Set<(next: T) => void>();
  return {
    get: () => value,
    set(next) {
      value = next;
      subscribers.forEach((notify) => notify(next));
    },
    watch(onValue) {
      subscribers.add(onValue);
      onValue(value);
      return () => subscribers.delete(onValue);
    },
  };
};

const capabilityOf =
  <F extends string>(table: Capabilities<F>) =>
  (feature: F): Capability =>
    table[feature] ?? 'unavailable';

export const sampleNav: NavSnapshot = { basket: BASKET, block: 1n, now: NOW, navWad: 900n * WAD, legs: [], marketOpen: true };
export const sampleRisk: RiskSnapshot = {
  basket: BASKET,
  block: 1n,
  now: NOW,
  onchain: { notch: 7, frozen: false },
  stored: { notch: 7, frozen: false, pendingNotch: 7, pendingSince: 0, pokedAt: NOW },
  hysteresis: { seconds: 432_000, known: true },
  fees: calibratedFeeSchedule,
  sigma: null,
  marketVariance: 0n,
  marketSamples: 30,
  lastDay: 0,
  legs: [],
};
export const sampleSeat: SeatSnapshot = {
  basket: BASKET,
  block: 1n,
  now: NOW,
  manager: null,
  auction: null,
  term: null,
  rent: null,
  minRent: [],
  lvrRent: null,
  durations: { auction: 900, term: 86_400 },
};
export const samplePool: PoolSnapshot = {
  basket: BASKET,
  poolId: '0x0000000000000000000000000000000000000000000000000000000000000001',
  currencies: [USDG, { ...USDG, symbol: 'TECH', decimals: 18 }],
  tickSpacing: 60,
  sqrtPriceX96: 2n ** 96n,
  tick: 0,
  liquidity: 1_000_000n,
};
export const sampleQuote: PoolQuote = {
  amountIn: 1_000_000_000n,
  amountOut: WAD,
  spotAmountOut: WAD,
  tokenIn: USDG,
  tokenOut: samplePool.currencies[1],
  venue: 'simulated',
};

const unavailable: TxResult = { kind: 'unavailable' };
const noAccount: SeatAccount = { refund: 0n, claims: [0n, 0n], operatorSet: false };
const noHistory: History = { points: [], startsAt: NOW, truncated: false, step: true };

export type FakeMarketData = MarketDataPort & { nav: Channel<NavSnapshot> };
export const createFakeMarketData = (capabilities: Capabilities<MarketFeature> = {}): FakeMarketData => {
  const nav = channel(sampleNav);
  return {
    nav,
    capability: capabilityOf(capabilities),
    listBaskets: async () => [BASKET_REF],
    readNav: async () => nav.get(),
    watchNav: () => nav.watch,
    history: async () => noHistory,
    legHistory: async () => [],
    marketHistory: async () => [],
  };
};

export type FakeRisk = RiskPort & { risk: Channel<RiskSnapshot> };
export const createFakeRisk = (
  capabilities: Capabilities<RiskFeature> = {},
  refresh: TxResult = unavailable,
): FakeRisk => {
  const risk = channel(sampleRisk);
  return {
    risk,
    capability: capabilityOf(capabilities),
    readRisk: async () => risk.get(),
    watchRisk: () => risk.watch,
    gradeHistory: async () => [],
    refresh: async () => refresh,
  };
};

export const createFakePool = (capabilities: Capabilities<'addRemove'> = {}, tx: TxResult = unavailable): PoolPort => ({
  capability: capabilityOf(capabilities),
  readPool: async () => samplePool,
  addLiquidity: async () => tx,
  removeLiquidity: async () => tx,
  mintedPosition: async () => null,
  readPositions: async () => [],
});

export type FakeSeat = SeatPort & { seat: Channel<SeatSnapshot> };
export const createFakeSeat = (
  capabilities: Capabilities<SeatFeature> = {},
  tx: TxResult = unavailable,
): FakeSeat => {
  const seat = channel(sampleSeat);
  return {
    seat,
    capability: capabilityOf(capabilities),
    readSeat: async () => seat.get(),
    watchSeat: () => seat.watch,
    readAccount: async () => noAccount,
    bid: async () => tx,
    settle: async () => tx,
    payOutRent: async () => tx,
    claimFees: async () => tx,
    withdrawRefund: async () => tx,
  };
};

export const createFakeTrade = (capabilities: Capabilities<'long' | 'mintRedeem' | 'claimOwed'> = {}, tx: TxResult = unavailable): TradePort => ({
  capability: capabilityOf(capabilities),
  quote: async () => sampleQuote,
  swap: async () => tx,
  mint: async () => tx,
  redeem: async () => tx,
  claimOwed: async () => tx,
  owedOf: async () => 0n,
  balanceOf: async () => null,
});

export const createFakeShortMarket = (capabilities: Capabilities<'short'> = {}, tx: TxResult = unavailable): ShortMarketPort => ({
  capability: capabilityOf(capabilities),
  quoteOpen: async () => ({ borrowRateApr: 0, maxLtv: 0, entryNav: 0n, liquidationNav: 0n, gradeFee: 0 }),
  open: async () => tx,
  close: async () => tx,
  positions: async () => [],
});

export type FakeScenario = ScenarioPort & { applied: ScenarioEvent[] };
export const createFakeScenario = (): FakeScenario => {
  const state: Channel<ScenarioState> = channel(initialScenario());
  const applied: ScenarioEvent[] = [];
  return { applied, apply: (event) => void applied.push(event), watch: state.watch };
};

export const sampleAssets: readonly ListedAsset[] = [{ token: { address: '0x0000000000000000000000000000000000000a01', symbol: 'QQQ', decimals: 18 }, priceWad: 500n * WAD }];
export const createFakeFactory = (capabilities: Capabilities<'create'> = {}, tx: TxResult = unavailable): FactoryPort & { calls: unknown[][] } => {
  const calls: unknown[][] = [];
  return {
    calls,
    capability: capabilityOf(capabilities),
    listAssets: async () => sampleAssets,
    createBasket: async (...args) => (calls.push(args.slice(0, 4)), tx),
    simulated: () => [],
  };
};

export const createFakePorts = (overrides: Partial<Ports> = {}): Ports => ({
  marketData: createFakeMarketData(),
  risk: createFakeRisk(),
  pool: createFakePool(),
  seat: createFakeSeat(),
  trade: createFakeTrade(),
  shortMarket: createFakeShortMarket(),
  factory: createFakeFactory(),
  ...overrides,
});
