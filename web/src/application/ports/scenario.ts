import type { ScenarioState } from '../../domain/scenario';
import type { Watch } from './capability';

export type ScenarioEvent =
  | { kind: 'setVol'; vol: number }
  | { kind: 'storm' }
  | { kind: 'calm' }
  | { kind: 'staleFeed' }
  | { kind: 'resolve' }
  | { kind: 'refresh' }
  | { kind: 'advanceDays'; days: number }
  | { kind: 'settleSeat' }
  | { kind: 'endTerm' };

export interface ScenarioPort {
  apply(event: ScenarioEvent): void;
  watch: Watch<ScenarioState>;
}
