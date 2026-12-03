import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FeeLadder } from './FeeLadder';

describe('FeeLadder', () => {
  it('marks the applied grade and explains the muted plus grades', () => {
    const html = renderToStaticMarkup(
      <FeeLadder symbol="TECH" rungs={[{ letter: 'A+', fee: '0.010%', height: 7, state: 'planned' }, { letter: 'A', fee: '0.010%', height: 7, state: 'applied' }]} />,
    );
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('they are planned');
    expect(html).toContain('price-risk study');
    expect(html).not.toContain('LVR');
  });
});
