import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FrontierContainer } from '../../../../containers/basket/FrontierContainer';
import { ActorOrbits, LandingClosing, LandingQuestions, PortfolioExcerpt, RiskProblem } from './LandingSections';

describe('landing sections', () => {
  it('shows the exact calibrated grade table', () => {
    const html = renderToStaticMarkup(<RiskProblem />);
    for (const cell of ['&lt;12%', '0.01%', '12% to &lt;20%', '0.0127%', '20% to &lt;30%', '0.031%', '≥30%', '0.1004%']) expect(html).toContain(`>${cell}<`);
    expect(html).toContain('calibrated, not final');
  });

  it('renders the solved frontier with mix 24 of 50 selected', () => {
    const html = renderToStaticMarkup(<FrontierContainer />);
    expect(html).toContain('50 optimized mixes');
    expect(html).toContain('>24 / 50<');
    expect(html).toContain('max="49"');
    expect(html.match(/data-peer=/g)).toHaveLength(5);
  });

  it('links every app action into /app and keeps the art decorative', () => {
    const html = renderToStaticMarkup(
      <>
        <PortfolioExcerpt />
        <ActorOrbits />
        <LandingQuestions />
        <LandingClosing />
      </>,
    );
    expect(html).toContain('10,174.32');
    expect(html).toMatch(/<img[^>]*alt=""[^>]*aria-hidden="true"/);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html).toMatch(/href="\/app"[^>]*>Open app</);
    expect(html).not.toContain('index.html');
  });
});
