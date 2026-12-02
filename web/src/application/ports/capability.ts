import type { Hex } from '../../domain/types';

export type Capability = 'unavailable' | 'preview' | 'live';
export interface Capable<F extends string> {
  capability(feature: F): Capability;
}

export type Unsubscribe = () => void;
export type PortError =
  | { kind: 'unreachable' }
  | { kind: 'reverted'; reason: string }
  | { kind: 'invalid'; detail: string };
export type Watch<T> = (onValue: (value: T) => void, onError: (error: PortError) => void) => Unsubscribe;
export type TxResult =
  | { kind: 'unavailable' }
  | { kind: 'simulated' }
  | { kind: 'sent'; hash: Hex }
  | { kind: 'rejected'; error: PortError };
