import type { Capability } from '../../application/ports/capability';
import type { RiskFeature, RiskPort, RiskSnapshot } from '../../application/ports/risk';
import { DEFAULT_HYSTERESIS_S } from '../../domain/grade';
import type { Address } from '../../domain/types';
import type { BlockTicker } from './blockTicker';
import type { WalletPort } from '../../application/ports/wallet';
import { encodePoke } from './encode/starr';
import { guarded, signerOf } from './sendPlan';
import type { ForkSnapshot } from './snapshot';
import type { ForkStorage } from './storage';
import { watchOnBlock } from './watch';

export type RiskDeps = { snapshot: ForkSnapshot; storage: ForkStorage; ticker: BlockTicker; wallet: WalletPort; oracle: Address };

const PREVIEW: readonly RiskFeature[] = ['calibratedFees'];

export function createForkRisk({ snapshot, storage, ticker, wallet, oracle }: RiskDeps): RiskPort {
  async function readRisk(basket: Address): Promise<RiskSnapshot> {
    const read = await snapshot.read(basket);
    const stored = await storage.readRisk(basket, read);
    const { sigma } = read;
    return {
      basket,
      block: read.block,
      now: read.now,
      onchain: read.onchain,
      stored,
      hysteresis: { seconds: DEFAULT_HYSTERESIS_S, known: false },
      fees: read.fees,
      sigma: sigma === null ? null : { sigma: sigma.sigma, beta: sigma.beta },
      marketVariance: read.marketVariance,
      marketSamples: read.marketSamples,
      lastDay: read.lastDay,
      legs: read.legs,
    };
  }

  return {
    capability: (feature): Capability => (feature === 'refresh' ? (signerOf(wallet) === null ? 'preview' : 'live') : PREVIEW.includes(feature) ? 'preview' : 'unavailable'),
    readRisk,
    watchRisk: (basket) => watchOnBlock(ticker, () => readRisk(basket)),
    gradeHistory: async () => [],
    refresh: (basket, onState) => guarded(wallet, async () => [encodePoke(oracle, basket)], onState),
  };
}
