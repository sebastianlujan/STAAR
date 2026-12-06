import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AllocationPoint, AllocationReady } from '../../../../../domain/allocation';
import { AllocationExplorer } from './AllocationExplorer';

const point: AllocationPoint = { id: 'p0', weights: [1], expectedReturn: .05, netReturn: null, volatility: .2, beta: 1,
  returnToRisk: .25, riskContributions: [1], historicalReturn: .1, maxDrawdown: .15, dailyCvar95: .03, tailCount: 3 };
const snapshot: AllocationReady = {
  status: 'ready', schemaVersion: 1, source: 'demo', modelVersion: 'test-v1', snapshotId: 'a'.repeat(64),
  basket: '0x0000000000000000000000000000000000000b01', chainId: null, block: null, asOf: '2026-11-30T21:05:00Z',
  assets: [{ token: '0x0000000000000000000000000000000000000a01', symbol: 'QQQ', units: 1, feed: 'synthetic' }],
  sampleCount: 60, missingCount: 0, confidence: 'limited', historyStart: '2026-09-01', historyEnd: '2026-11-30',
  amount: 10000, cap: 1, costs: null, frontier: [point], current: { ...point, id: 'current' }, equal: { ...point, id: 'equal' },
  highlights: { minimumRisk: 'p0', highestReturn: 'p0', bestReturnToRisk: 'p0', bestNetReturn: null },
  solver: { method: 'SLSQP', targets: 50, failures: 0, tolerance: 1e-7 },
  benchmark: { symbol: 'SPY', historicalReturn: .1, maxDrawdown: .1, dailyCvar95: .02, tailCount: 3 },
};
const render = (data = snapshot) => renderToStaticMarkup(<AllocationExplorer snapshot={data} busy={false}
  controls={{ amount: 10000 }} onCompare={() => undefined} now={Date.parse('2026-12-02T21:05:00Z')} />);

describe('allocation explorer', () => {
  it('labels synthetic estimates, unknown costs and limited history', () => {
    const html = render();
    expect(html).toContain('Synthetic demo · not market evidence');
    expect(html).toContain('Limited history');
    expect(html).toContain('net ranking is unavailable');
    expect(html).toContain('Current basket');
    expect(html).toContain('Equal weights');
    expect(html).toContain('QQQ');
    expect(html).not.toContain('APY');
  });
  it('offers keyboard selection, labeled controls and an accessible chart table', () => {
    const html = render();
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-label="Allocation 1:');
    expect(html).toContain('aria-label="Risk budget"');
    expect(html).toContain('All solved allocations');
    expect(html).toContain('Select 1');
  });
  it('shows stale live data and nonpositive modeled returns without a recommendation', () => {
    const html = render({ ...snapshot, source: 'live', frontier: [{ ...point, expectedReturn: -.1 }],
      highlights: { ...snapshot.highlights, bestReturnToRisk: null } });
    expect(html).toContain('Stale history');
    expect(html).toContain('No positive-return allocation is recommended');
  });
  it('renders an unavailable state and retry action without a fabricated frontier', () => {
    const html = renderToStaticMarkup(<AllocationExplorer snapshot={{ status: 'unavailable', reason: 'No daily history' }}
      busy={false} controls={{ amount: 10000 }} onCompare={() => undefined} now={0} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('Update comparison');
    expect(html).not.toContain('<svg');
  });
});
