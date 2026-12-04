import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GradeRing } from './GradeRing';

describe('GradeRing', () => {
  it('lights only the band of the letter and shows the letter as text', () => {
    const html = renderToStaticMarkup(<GradeRing grade={{ kind: 'graded', notch: 7, letter: 'C' }} />);
    expect(html.match(/data-active="true"/g)).toHaveLength(1);
    expect(html).toMatch(/data-band="C" data-active="true"/);
    expect(html).toContain('>C</span>');
  });

  it('lights nothing for an ungraded basket', () => {
    const html = renderToStaticMarkup(<GradeRing grade={{ kind: 'ungraded' }} />);
    expect(html).not.toContain('data-active="true"');
  });
});
