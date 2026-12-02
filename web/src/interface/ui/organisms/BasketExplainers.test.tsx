import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { calibratedFeeSchedule } from '../../../domain/fee';
import { feeBarsOf } from '../../../domain/explain';
import type { ExplainerView } from '../../../application/use-cases/explainerView';
import { BasketExplainers } from './BasketExplainers';

const view: ExplainerView = {
  legs: [{ token: '0x0000000000000000000000000000000000000a01' as const, weight: 0.6, share: 0.72 }],
  reason: { vol: 0.184, beta: 1.12, band: 'B', range: '12% to 20%' },
  samples: 180,
  bars: feeBarsOf(calibratedFeeSchedule, { kind: 'graded', notch: 4, letter: 'B' }),
};

const html = (v = view, symbols: Record<string, string> = { '0x0000000000000000000000000000000000000a01': 'NVDA' }) =>
  renderToStaticMarkup(<BasketExplainers view={v} symbols={symbols} />);

describe('BasketExplainers', () => {
  it('shows allocation against risk share, the reason and the fee by grade', () => {
    const out = html();
    expect(out).toContain('NVDA');
    expect(out).toContain('60.0% / 72.0%');
    expect(out).toContain('18.4%');
    expect(out).toContain('0.127%');
    expect(out.split('needs fundamentals (planned)')).toHaveLength(5);
  });

  it('says so when there is no history to explain the grade', () => {
    expect(html({ ...view, reason: null }, {})).toContain('Not enough price history');
  });
});
