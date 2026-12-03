import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppTopBar } from './AppTopBar';
import { BottomTabs } from './BottomTabs';

describe('app navigation', () => {
  it('lists the five sections in order and marks only the active one', () => {
    const html = renderToStaticMarkup(<BottomTabs active="earn" />);
    expect(html.match(/>(Baskets|Portfolio|Earn|Curate|Protocol)</g)).toEqual(['>Baskets<', '>Portfolio<', '>Earn<', '>Curate<', '>Protocol<']);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>Earn</);
  });

  it('renders the status slot next to the links', () => {
    const html = renderToStaticMarkup(<AppTopBar active={null} status={<b>slot</b>} />);
    expect(html).toContain('<b>slot</b>');
    expect(html).not.toContain('aria-current');
  });
});
