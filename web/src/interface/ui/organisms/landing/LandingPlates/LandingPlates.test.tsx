import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlateOne, PlateSeven, PlateThree, PlateTwo } from './LandingPlates';

describe('landing plates', () => {
  it('anchors each plate for the hero link', () => {
    expect(renderToStaticMarkup(<PlateThree>story</PlateThree>)).toContain('id="plate-3"');
    expect(renderToStaticMarkup(<PlateOne />)).toContain('id="plate-1"');
    expect(renderToStaticMarkup(<PlateTwo />)).toContain('id="plate-2"');
  });

  it('says one grade fee and never a manager fee', () => {
    const html = renderToStaticMarkup(<PlateTwo />);
    expect(html).toContain('one grade fee');
    expect(html).not.toMatch(/manager/i);
  });

  it('shows letters with bands and fees from the domain, each labelled', () => {
    const html = renderToStaticMarkup(<PlateTwo />);
    for (const letter of ['A', 'B', 'C', 'D']) expect(html).toContain(`>${letter}</span>`);
    expect(html).toContain('under 12%');
    for (const fee of ['0.01%', '0.0127%', '0.031%', '0.1004%']) expect(html).toContain(`>${fee}<`);
    expect(html).toContain('Calibrated (LVR study)');
    expect(html).not.toMatch(/notch/i);
  });
});

describe('PlateSeven', () => {
  it('splits the grade fee and rent without hourly or manager claims', () => {
    const html = renderToStaticMarkup(<PlateSeven />);
    expect(html).toContain('id="plate-7"');
    expect(html).toContain('10 to 150 USDG a day');
    expect(html).not.toMatch(/hourly|manager/i);
  });
});
