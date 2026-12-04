import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StarrSymbol } from './Symbol';

describe('StarrSymbol', () => {
  it('draws the two reflected wings and hides from assistive tech by default', () => {
    const html = renderToStaticMarkup(<StarrSymbol />);
    expect(html).toContain('fill="#A9D9E5"');
    expect(html).toContain('fill="#C66B3E"');
    expect(html).toContain('transform="scale(1 -1)"');
    expect(html).toContain('aria-hidden="true"');
  });

  it('is an image with a name when a title is given', () => {
    const html = renderToStaticMarkup(<StarrSymbol title="STARR" size={48} />);
    expect(html).toContain('role="img"');
    expect(html).toContain('<title>STARR</title>');
    expect(html).toContain('width="48"');
  });
});
