import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ComingSoon } from './ComingSoon';

describe('ComingSoon', () => {
  it('renders nothing when the capability is live', () => {
    expect(renderToStaticMarkup(<ComingSoon capability="live" note="x" />)).toBe('');
  });

  it('renders the chip for preview without the note', () => {
    const html = renderToStaticMarkup(<ComingSoon capability="preview" note="Opens a short" />);
    expect(html).toContain('Coming soon');
    expect(html).not.toContain('Opens a short');
  });

  it('renders the chip, the line and the link for unavailable', () => {
    const html = renderToStaticMarkup(<ComingSoon capability="unavailable" note="Short selling" href="/adr" />);
    expect(html).toContain('Coming soon');
    expect(html).toContain('<a href="/adr">Short selling</a>');
  });
});
