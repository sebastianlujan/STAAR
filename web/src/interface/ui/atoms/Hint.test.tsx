import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Hint } from './Hint';

describe('Hint', () => {
  it('is a focusable term described by its tooltip', () => {
    const html = renderToStaticMarkup(<Hint term="Fee" text="Set by the risk grade." />);
    const id = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(html).toMatch(/<button type="button"[^>]*>Fee<\/button>/);
    expect(id).toBeTruthy();
    expect(html).toContain(`<span role="tooltip" id="${id}"`);
    expect(html).toContain('Set by the risk grade.');
  });
});
