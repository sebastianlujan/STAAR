import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnalyticsDialog } from './AnalyticsDialog';

const props = { open: true, tab: 'compare', onTab: () => undefined, onClose: () => undefined, symbol: 'TECH', legs: null, symbols: {}, historyOf: () => null } as const;

describe('AnalyticsDialog', () => {
  it('names the comparison a synthetic preview in demo and synthetic assumptions on live data', () => {
    expect(renderToStaticMarkup(<AnalyticsDialog {...props} demo />)).toContain('Synthetic model · preview only');
    const live = renderToStaticMarkup(<AnalyticsDialog {...props} />);
    expect(live).toContain('Synthetic assumptions');
    expect(live).not.toContain('preview only');
  });
});
