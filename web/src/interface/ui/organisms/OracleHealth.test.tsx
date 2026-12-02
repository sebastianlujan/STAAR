import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OracleHealth, type OracleHealthProps } from './OracleHealth';

const props: OracleHealthProps = {
  symbol: 'TECH',
  maxAge: '25 h',
  legs: [{ symbol: 'QQQ', age: '30 h 0 min', stale: true, samples: 40 }],
  marketSamples: 40,
  lastSampled: 'Wednesday',
  reasons: [{ what: 'The QQQ feed is older than 25h.', fix: 'The feed posts a new round.' }],
  stored: 'Open',
  live: 'would pause',
  synced: false,
};

describe('OracleHealth', () => {
  it('shows stale legs, freeze reasons and the flag mismatch', () => {
    const html = renderToStaticMarkup(<OracleHealth {...props} />);
    expect(html).toContain('Stale');
    expect(html).toContain('The QQQ feed is older than 25h.');
    expect(html).toContain('refresh the grade');
  });

  it('reports a clean state', () => {
    expect(renderToStaticMarkup(<OracleHealth {...props} reasons={[]} synced />)).toContain('every check passes');
  });
});
