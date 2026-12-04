import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Odometer } from './Odometer';

describe('Odometer', () => {
  it('renders one element per character and never announces changes', () => {
    const html = renderToStaticMarkup(<Odometer value="$900.00" />);
    expect(html.match(/<span class="[^"]*char[^"]*"/g)).toHaveLength(7);
    expect(html).not.toContain('aria-live');
  });

  it('carries the direction for the up and down tint', () => {
    expect(renderToStaticMarkup(<Odometer value="1" direction="up" />)).toContain('data-direction="up"');
    expect(renderToStaticMarkup(<Odometer value="1" direction="down" />)).toContain('data-direction="down"');
    expect(renderToStaticMarkup(<Odometer value="1" />)).toContain('data-direction="flat"');
  });
});
