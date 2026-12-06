import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDemoAdapters } from '../../../infrastructure/demo';
import { createFakePorts } from '../../../application/testing/fakes';
import { watchBasketRisk } from '../../../application/use-cases/watchBasketRisk';
import { useWatched } from './useWatched';

const state = vi.hoisted(() => ({ value: {} as unknown, services: {} as unknown, effect: null as (() => unknown) | null }));
vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), useState: (initial: unknown) => { state.value = initial; return [initial, (update: unknown) => { state.value = typeof update === 'function' ? update(state.value) : update; }]; }, useEffect: (effect: () => unknown) => { state.effect = effect; } }));
vi.mock('../../ServicesProvider', () => ({ useServices: () => state.services }));

describe('watch subscription failure', () => {
  beforeEach(() => { state.effect = null; });
  it('shows unavailable instead of crashing when an address is not present in the selected source', () => {
    const demo = createDemoAdapters({ seed: 42, schedule: () => () => undefined });
    state.services = { status: 'ready', services: { ports: createFakePorts(demo) } };
    useWatched((ports) => watchBasketRisk(ports, '0x0000000000000000000000000000000000000bad'), 'unknown-address');
    expect(() => state.effect!()).not.toThrow();
    expect(state.value).toEqual({ status: 'error' });
  });
});
