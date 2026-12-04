import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FeeExplainer } from './FeeExplainer';

describe('FeeExplainer', () => {
  it('explains the fee by the grade letter', () => {
    const text = renderToStaticMarkup(<FeeExplainer percent="0.40%" letter="C" />).replace(/<!-- -->|<[^>]+>/g, '');
    expect(text).toBe('Why 0.40%? This basket moves like a C.');
  });
});
