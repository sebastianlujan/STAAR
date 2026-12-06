import { describe, expect, it, vi } from 'vitest';
import { healthOf } from '../../../domain/protocol';
import { keeperActionsOf } from './keeperView';

const row = { address: '0x1' as const, symbol: 'TECH', health: healthOf({ now: 1_796_212_800, lastDay: 20_424, marketSamples: 30, legs: [] }, false), ladder: [] };

describe('keeperActionsOf', () => {
  it('leaves sample as coming soon and gates poke and drip on live capability', () => {
    const poke = vi.fn();
    const [sample, pokeRow, drip] = keeperActionsOf(row, { poke: 'live', drip: 'connect' }, { poke, drip: vi.fn() });
    expect(sample?.button).toBeNull();
    expect(pokeRow?.button).toMatchObject({ label: 'Refresh grade', disabled: false });
    pokeRow?.button?.onClick();
    expect(poke).toHaveBeenCalledOnce();
    expect(drip?.button).toMatchObject({ label: 'Connect a wallet on the fork', disabled: true });
  });

  it('asks a wallet on the wrong chain to switch', () => {
    const [, pokeRow] = keeperActionsOf(row, { poke: 'switch', drip: 'live' }, { poke: vi.fn(), drip: vi.fn() });
    expect(pokeRow?.button).toMatchObject({ label: 'Switch to the fork', disabled: true });
  });

  it('flags a stored flag that differs from the live state', () => {
    const lagging = { ...row, health: { ...row.health, liveFrozen: true } };
    expect(keeperActionsOf(lagging, { poke: 'live', drip: 'live' }, { poke: vi.fn(), drip: vi.fn() })[1]?.status).toContain('would change');
  });
});
