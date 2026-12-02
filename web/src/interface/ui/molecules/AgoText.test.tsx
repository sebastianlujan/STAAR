import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AgoText } from './AgoText';

describe('AgoText', () => {
  it('reads the age and never announces changes', () => {
    const html = renderToStaticMarkup(<AgoText seconds={185} />);
    expect(html).toContain('Updated 3 min ago');
    expect(html).not.toContain('aria-live');
  });
});
