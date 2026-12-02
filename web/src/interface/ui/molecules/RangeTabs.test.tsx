import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RangeTabs } from './RangeTabs';

describe('RangeTabs', () => {
  it('marks only the active range as pressed', () => {
    const html = renderToStaticMarkup(<RangeTabs ranges={['1D', '1W', '1M']} active="1W" onSelect={() => undefined} />);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-pressed="true"[^>]*>1W</);
    expect(html.match(/<button/g)).toHaveLength(3);
  });
});
