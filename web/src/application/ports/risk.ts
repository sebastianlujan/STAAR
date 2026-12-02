import type { FreezeLeg } from '../../domain/freeze';
import type { TxProgress } from './wallet';
import type { Hysteresis, StoredRisk } from '../../domain/grade';
import type { RiskLeg } from '../../domain/risk';
import type { Address, FeeSchedule, Notch, Seconds, Wad } from '../../domain/types';
import type { Capable, TxResult, Watch } from './capability';
import type { HistoryRange } from './marketData';

export type LegRisk = RiskLeg & FreezeLeg & { token: Address };
export type RiskSnapshot = {
  basket: Address;
  block: bigint | null;
  now: Seconds;
  onchain: { notch: Notch; frozen: boolean };
  stored: StoredRisk | null;
  hysteresis: Hysteresis;
  fees: FeeSchedule;
  sigma: { sigma: Wad; beta: Wad } | null;
  marketVariance: Wad;
  marketSamples: number;
  lastDay: number;
  legs: readonly LegRisk[];
};
export type GradeEvent = { t: Seconds; notch: Notch; frozen: boolean };
export type RiskFeature = 'refresh' | 'recordPrices' | 'gradeHistory' | 'distanceToDefault' | 'calibratedFees' | 'mainnet';

export interface RiskPort extends Capable<RiskFeature> {
  readRisk(basket: Address): Promise<RiskSnapshot>;
  watchRisk(basket: Address): Watch<RiskSnapshot>;
  gradeHistory(basket: Address, range: HistoryRange): Promise<readonly GradeEvent[]>;
  refresh(basket: Address, onState?: TxProgress): Promise<TxResult>;
}
