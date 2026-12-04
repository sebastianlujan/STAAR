import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatTile } from './StatTile';

describe('StatTile', () => {
  it('renders label and value, and the hint only when given', () => {
    const html = renderToStaticMarkup(<StatTile label="TVL" value="1,200 USDG" />);
    expect(html).toContain('TVL');
    expect(html).toContain('1,200 USDG');
    expect(renderToStaticMarkup(<StatTile label="TVL" value="1" hint="Placeholder" />)).toContain('Placeholder');
  });
});
