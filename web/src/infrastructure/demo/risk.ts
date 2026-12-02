import type { GradeEvent, LegRisk, RiskPort, RiskSnapshot } from '../../application/ports/risk';
import { calibratedFeeSchedule } from '../../domain/fee';
import { DEFAULT_HYSTERESIS_S } from '../../domain/grade';
import { contributionsOf, weightsOf } from '../../domain/risk';
import { WAD, toWad } from '../../domain/wad';
import { BASKET, legToken, priceWadOf } from './basket';
import type { DemoEngine, EngineSnapshot } from './engine';
import { BASKET_LEGS, marketVolFor } from './market';

const TRADING_DAYS = 252;
const GRADE_EVENT_NOTCHES = [10, 7] as const;
const SPAN_S = { '1D': 86_400, '1W': 604_800, '1M': 2_592_000, '3M': 7_776_000, '1Y': 31_536_000, ALL: 63_072_000 } as const;

const varianceOf = (vol: number) => toWad((vol * vol) / TRADING_DAYS);

function riskOf(snapshot: EngineSnapshot): RiskSnapshot {
  const { scenario } = snapshot;
  const legs: LegRisk[] = BASKET_LEGS.map((leg) => ({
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
  const marketVariance = varianceOf(marketVolFor(scenario.vol));
  return {
    basket: BASKET,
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
    readRisk: async () => riskOf(engine.snapshot()),
    watchRisk: () => (onValue) => {
      onValue(riskOf(engine.snapshot()));
      return engine.subscribe((snapshot) => onValue(riskOf(snapshot)));
    },
    gradeHistory: async (_basket, range): Promise<readonly GradeEvent[]> => {
      const { now, scenario } = engine.snapshot();
      const current = scenario.stored.notch ?? 11;
      const earlier = GRADE_EVENT_NOTCHES.find((notch) => notch !== current) ?? 10;
      return [
        { t: now - SPAN_S[range] / 2, notch: earlier, frozen: false },
        { t: now - SPAN_S[range] / 4, notch: current, frozen: false },
      ];
    },
    refresh: async () => {
      engine.apply({ kind: 'refresh' });
      return { kind: 'simulated' };
    },
  };
}
