import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StoryFrame } from './StoryFrame';

describe('StoryFrame', () => {
  it('renders only what the step shows', () => {
    const html = renderToStaticMarkup(<StoryFrame vol="24%" />);
    expect(html).toContain('24%');
    expect(html).not.toContain('Grade fee');
  });

  it('explains the fee with the grade and shows a pending upgrade', () => {
    const html = renderToStaticMarkup(<StoryFrame grade={{ kind: 'graded', notch: 10, letter: 'D' }} fee="0.100%" pending={{ letter: 'A', percent: '0.010%', remaining: '5 days' }} />);
    expect(html).toContain('Why 0.100%? This basket moves like a D.');
    expect(html).toContain('Grade A pending');
  });

  it('pauses with LP exits open and a plain reason when frozen', () => {
    const html = renderToStaticMarkup(<StoryFrame freeze={{ state: 'frozen', reason: 'Daily price records are behind.' }} />);
    expect(html).toContain('Paused for safety · exits stay open');
    expect(html).toContain('Daily price records are behind.');
  });
});
