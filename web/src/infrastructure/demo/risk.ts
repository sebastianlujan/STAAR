import { RANGE_SECONDS as SPAN_S } from '../../application/ports/marketData';
import type { GradeEvent, LegRisk, RiskPort, RiskSnapshot } from '../../application/ports/risk';
import { calibratedFeeSchedule } from '../../domain/fee';
import { DEFAULT_HYSTERESIS_S } from '../../domain/grade';
import { contributionsOf, weightsOf } from '../../domain/risk';
import { WAD, toWad } from '../../domain/wad';
import type { Address } from '../../domain/types';
import { demoBasketOf, legToken, priceWadOf, scenarioOf } from './basket';
import type { DemoEngine, EngineSnapshot } from './engine';
import { marketVolFor } from './market';

const TRADING_DAYS = 252;
const GRADE_EVENT_NOTCHES = [10, 7] as const;

const varianceOf = (vol: number) => toWad((vol * vol) / TRADING_DAYS);

function riskOf(snapshot: EngineSnapshot, basket: Address): RiskSnapshot {
  const ref = demoBasketOf(basket);
  const scenario = scenarioOf(snapshot, ref);
  const legs: LegRisk[] = ref.legs.map((leg) => ({
    symbol: leg.symbol,
    token: legToken(leg).address,
    feed: legToken(leg).address,
    samples: scenario.samples,
    paused: false,
    oraclePaused: false,
    updatedAt: snapshot.updatedAt,
    units: WAD,
    lastPrice: priceWadOf(snapshot, leg),
    beta: toWad(leg.beta),
    idio: varianceOf(leg.idioVol),
  }));
  const marketVariance = varianceOf(marketVolFor(snapshot.scenario.vol));
  return {
    basket: ref.address,
    block: null,
    now: snapshot.now,
    onchain: { notch: scenario.stored.notch ?? 11, frozen: scenario.stored.frozen },
    stored: scenario.stored,
    hysteresis: { seconds: DEFAULT_HYSTERESIS_S, known: true },
    fees: calibratedFeeSchedule,
    sigma: { sigma: toWad(scenario.vol), beta: contributionsOf(weightsOf(legs), legs, marketVariance).betaB },
    marketVariance,
    marketSamples: scenario.samples,
    lastDay: scenario.lastDay,
    legs,
  };
}

export function createDemoRisk(engine: DemoEngine): RiskPort {
  return {
    capability: (feature) =>
      feature === 'gradeHistory' ? 'live' : feature === 'refresh' || feature === 'calibratedFees' ? 'preview' : 'unavailable',
    readRisk: async (basket) => riskOf(engine.snapshot(), basket),
    watchRisk: (basket) => (onValue) => {
      onValue(riskOf(engine.snapshot(), basket));
      return engine.subscribe((snapshot) => onValue(riskOf(snapshot, basket)));
    },
    gradeHistory: async (basket, range): Promise<readonly GradeEvent[]> => {
      const snapshot = engine.snapshot();
      const { now } = snapshot;
      const scenario = scenarioOf(snapshot, demoBasketOf(basket));
      const current = scenario.stored.notch ?? 11;
      const earlier = GRADE_EVENT_NOTCHES.find((notch) => notch !== current) ?? 10;
      return [
        { t: now - SPAN_S[range] / 2, notch: earlier, frozen: false },
        { t: now - SPAN_S[range] / 4, notch: current, frozen: false },
        { t: now - SPAN_S[range] / 8, notch: current, frozen: true },
        { t: now - SPAN_S[range] / 16, notch: current, frozen: false },
      ];
    },
    refresh: async () => {
      engine.apply({ kind: 'refresh' });
      return { kind: 'simulated' };
    },
  };
}
