import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Skeleton } from './Skeleton';

describe('Skeleton', () => {
  it('renders the requested number of hidden lines and a readable label', () => {
    const html = renderToStaticMarkup(<Skeleton lines={4} label="Loading markets" />);
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(4);
    expect(html).toContain('>Loading markets<');
  });
});
