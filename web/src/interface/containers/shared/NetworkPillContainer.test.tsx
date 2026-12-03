import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../ServicesProvider';
import { NetworkPillContainer, networkOf } from './NetworkPillContainer';

describe('networkOf', () => {
  it('names the fork chain or the simulation', () => {
    expect(networkOf(null)).toBeNull();
    expect(networkOf({ kind: 'fork', chainId: 466399, chainName: 'STARR fork', watchHealth: () => () => undefined })).toBe('STARR fork');
    expect(networkOf({ kind: 'demo', reason: 'config-unavailable', seed: 42 })).toBe('Simulation');
  });

  it('renders nothing while the source is detected', () => {
    expect(renderToStaticMarkup(<ServicesProvider><NetworkPillContainer /></ServicesProvider>)).toBe('');
  });
});
