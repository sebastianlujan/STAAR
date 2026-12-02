import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Constellation } from './Constellation';

const legs = [
  { symbol: 'QQQ', weight: 5 },
  { symbol: 'NVDA', weight: 3 },
  { symbol: 'TSLA', weight: 2 },
];

describe('Constellation', () => {
  it('draws one star per leg and names the legs', () => {
    const html = renderToStaticMarkup(<Constellation legs={legs} />);
    expect(html.match(/<circle/g)).toHaveLength(3);
    expect(html).toContain('aria-label="QQQ, NVDA, TSLA"');
  });

  it('is generated from the legs, so the same legs give the same markup', () => {
    expect(renderToStaticMarkup(<Constellation legs={legs} />)).toBe(renderToStaticMarkup(<Constellation legs={[...legs]} />));
  });

  it('sizes a star by its weight', () => {
    const radii = [...renderToStaticMarkup(<Constellation legs={legs} />).matchAll(/ r="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(radii[0]).toBeGreaterThan(radii[2] ?? Infinity);
  });
});
