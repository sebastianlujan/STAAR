import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TxStatus } from './TxStatus';

describe('TxStatus', () => {
  it('shows the icon, the text and the tone', () => {
    const html = renderToStaticMarkup(<TxStatus icon="warning" text="Bid at least the floor shown." tone="bad" />);
    expect(html).toContain('<svg');
    expect(html).toContain('data-tone="bad"');
    expect(html.replace(/<[^>]+>/g, '')).toBe('Bid at least the floor shown.');
  });
});
