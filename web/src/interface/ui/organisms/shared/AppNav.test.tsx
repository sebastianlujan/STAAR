import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppTopBar } from './AppTopBar/AppTopBar';
import { BottomTabs } from './BottomTabs/BottomTabs';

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
});
