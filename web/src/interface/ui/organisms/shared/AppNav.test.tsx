import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AppTopBar } from './AppTopBar/AppTopBar';
import { BottomTabs } from './BottomTabs/BottomTabs';

// marks every next/link anchor, so a test can tell client navigation from a plain page load
vi.mock('next/link', () => ({ default: ({ prefetch: _prefetch, ...props }: ComponentProps<'a'> & { prefetch?: boolean }) => <a data-next-link="" {...props} /> }));

describe('app navigation', () => {
  it('lists the five sections in order and marks only the active one', () => {
    const html = renderToStaticMarkup(<BottomTabs active="earn" />);
    expect(html.match(/>(Markets|Portfolio|Liquidity|Curate|Protocol)</g)).toEqual(['>Markets<', '>Portfolio<', '>Liquidity<', '>Curate<', '>Protocol<']);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>Liquidity</);
  });

  it('renders the status slot next to the links', () => {
    const html = renderToStaticMarkup(<AppTopBar active={null} status={<b>slot</b>} />);
    expect(html).toContain('<b>slot</b>');
    expect(html).not.toContain('aria-current');
  });

  it('shows the Starr wordmark as the home link, with no star glyph', () => {
    const html = renderToStaticMarkup(<AppTopBar active={null} status={null} />);
    expect(html).toMatch(/<a [^>]*aria-label="Starr home"[^>]*href="\/"[^>]*>Starr<\/a>/);
    expect(html).not.toMatch(/aria-label="Starr home"[^>]*>[^<]*<svg/);
  });

  it('loads the static landing with a plain anchor, never a prefetching client link', () => {
    const html = renderToStaticMarkup(<AppTopBar active={null} status={null} />);
    expect(html).toContain('data-next-link');
    expect(html.match(/<a [^>]*aria-label="Starr home"[^>]*>/)?.[0]).not.toContain('data-next-link');
  });
});
