import { describe, expect, it } from 'vitest';
import type { WalletState } from '../../../application/ports/wallet';
import type { DataSource } from '../../composition';
import { gateStateOf } from './gateState';

const fork = { kind: 'fork', chainId: 1, chainName: 'fork', watchHealth: () => () => undefined } satisfies DataSource;
const demo = { kind: 'demo', reason: 'config-unavailable', seed: 1 } satisfies DataSource;
const connected = (onForkChain: boolean): WalletState => ({ kind: 'connected', address: '0x1', onForkChain });

describe('gateStateOf', () => {
  it('is live whenever the port says live', () => {
    expect(gateStateOf('live', { kind: 'disconnected' }, fork)).toBe('live');
  });

  it('asks a disconnected or missing wallet on the fork to connect', () => {
    expect(gateStateOf('preview', { kind: 'disconnected' }, fork)).toBe('connect');
    expect(gateStateOf('preview', { kind: 'unavailable' }, fork)).toBe('connect');
  });

  it('asks a wallet on the wrong chain to switch', () => {
    expect(gateStateOf('preview', connected(false), fork)).toBe('switch');
  });

  it('keeps coming soon for features the fork has not built', () => {
    expect(gateStateOf('unavailable', { kind: 'disconnected' }, fork)).toBe('comingSoon');
    expect(gateStateOf('preview', connected(true), fork)).toBe('comingSoon');
  });

  it('marks simulated data as demo', () => {
    expect(gateStateOf('preview', { kind: 'disconnected' }, demo)).toBe('demo');
  });
});
