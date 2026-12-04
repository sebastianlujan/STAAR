import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Badge, type BadgeTone } from './Badge';

describe('Badge', () => {
  it('renders its text for every tone', () => {
    for (const tone of ['neutral', 'up', 'down', 'accent'] as BadgeTone[]) {
      const html = renderToStaticMarkup(<Badge tone={tone}>Fee</Badge>);
      expect(html).toContain(`data-tone="${tone}"`);
      expect(html).toContain('>Fee<');
    }
  });

  it('defaults to neutral', () => {
    expect(renderToStaticMarkup(<Badge>Fee</Badge>)).toContain('data-tone="neutral"');
  });
});
