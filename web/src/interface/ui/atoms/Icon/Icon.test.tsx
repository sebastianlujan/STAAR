import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Icon } from './Icon';

describe('Icon', () => {
  it('is hidden from assistive tech beside a label', () => {
    const html = renderToStaticMarkup(<Icon name="basket" />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('stroke="currentColor"');
  });

  it('exposes an accessible name when labelled', () => {
    const html = renderToStaticMarkup(<Icon name="check" aria-label="Done" />);
    expect(html).toContain('role="img"');
    expect(html).not.toContain('aria-hidden');
  });
});
