import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FreezeBanner } from './FreezeBanner';

describe('FreezeBanner', () => {
  it('reads the pause copy in a status region', () => {
    const html = renderToStaticMarkup(<FreezeBanner />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Paused for safety · exits stay open');
  });

  it('adds the reason when given', () => {
    expect(renderToStaticMarkup(<FreezeBanner reason="Feed is stale" />)).toContain('Feed is stale');
  });
});
