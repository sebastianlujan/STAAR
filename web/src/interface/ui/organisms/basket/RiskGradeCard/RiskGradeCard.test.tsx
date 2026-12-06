import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RiskGradeCard } from './RiskGradeCard';

const grade = { kind: 'graded', notch: 4, letter: 'B' } as const;

describe('RiskGradeCard', () => {
  it('shows the letter with vol, beta and samples', () => {
    const out = renderToStaticMarkup(<RiskGradeCard grade={grade} reason={{ vol: 0.184, beta: 1.12, band: 'B', range: '12% to 20%' }} samples={180} />);
    expect(out).toContain('>B<');
    expect(out).toContain('18.4%');
    expect(out).toContain('1.12');
    expect(out).toContain('180');
  });

  it('omits vol and beta when there is no history, never faking them', () => {
    const out = renderToStaticMarkup(<RiskGradeCard grade={{ kind: 'ungraded' }} reason={null} samples={3} />);
    expect(out).not.toContain('Vol<');
    expect(out).not.toContain('Beta<');
    expect(out).toContain('Not enough price history');
    expect(out).toContain('Not graded');
  });
});
