import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GradeBadge } from './GradeBadge';

describe('GradeBadge', () => {
  it('exposes the letter as text for a graded basket', () => {
    const html = renderToStaticMarkup(<GradeBadge grade={{ kind: 'graded', notch: 7, letter: 'C' }} />);
    expect(html).toContain('>C<');
    expect(html).toContain('data-band="C"');
  });

  it('keeps the band for a minus letter and shows the letter only', () => {
    const html = renderToStaticMarkup(<GradeBadge grade={{ kind: 'graded', notch: 8, letter: 'C-' }} />);
    expect(html).toContain('>C-<');
    expect(html).toContain('data-band="C"');
    expect(html).not.toMatch(/notch/i);
  });

  it('never shows a grade for an ungraded basket', () => {
    const html = renderToStaticMarkup(<GradeBadge grade={{ kind: 'ungraded' }} />);
    expect(html).toContain('>Not graded<');
    expect(html).toContain('data-band="none"');
    expect(html).not.toContain('D-');
  });
});
