import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DataSource } from '../composition';
import { NetworkChip } from '../ui/molecules/NetworkChip';
import { networkChipOf } from './NetworkChipContainer';

const fork = { kind: 'fork', chainName: 'STARR Robinhood Chain fork' } as DataSource;
const demo = { kind: 'demo', reason: 'no fork server', seed: 1 } as unknown as DataSource;

describe('networkChipOf', () => {
  it('names the chain without the project prefix and shows fork health as state', () => {
    expect(networkChipOf(fork, 'live')).toEqual({ name: 'Robinhood Chain', logo: 'HOOD', state: 'live', detail: 'Local fork · live' });
    expect(networkChipOf(fork, 'offline')).toMatchObject({ state: 'offline', detail: 'Local fork · not responding' });
  });

  it('reports detection and simulated data', () => {
    expect(networkChipOf(null, 'live')).toMatchObject({ name: 'Connecting', state: 'checking' });
    expect(networkChipOf(demo, 'live')).toMatchObject({ name: 'Simulation', state: 'demo', detail: 'Simulated data, reason: no fork server' });
  });
});

describe('NetworkChip', () => {
  it('puts the state in the accessible name and the tooltip', () => {
    const html = renderToStaticMarkup(<NetworkChip {...networkChipOf(fork, 'live')} />);
    expect(html).toContain('aria-label="Network: Robinhood Chain, live"');
    expect(html).toContain('title="Local fork · live"');
    expect(html).toContain('data-state="live"');
  });
});
