import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { storyOf } from '../../../domain/story';
import { StoryContainer, stageStepsOf } from './StoryContainer';

const steps = stageStepsOf(storyOf());
const summaries = (id: string) => steps.find((s) => s.id === id)?.frames.map((f) => f.summary);

describe('story container', () => {
  it('server-renders step 1 with its dots and the static list', () => {
    const html = renderToStaticMarkup(<StoryContainer />);
    expect(html).toContain('A fixed fee ignores risk');
    expect(html).toContain('aria-label="Step 1 of 6"');
    expect(html.match(/<ol/g)).toHaveLength(1);
    expect(html).toContain('If the data goes stale, swaps pause');
  });

  it('reads every number from the scenario engine', () => {
    expect(summaries('pain')).toEqual(['24% volatility, fee 0.031%', '65% volatility, fee 0.031%']);
    expect(summaries('fee')).toEqual(['24% volatility, grade C, fee 0.031%']);
    expect(summaries('storm')).toEqual([
      '65% volatility, grade D, fee 0.100%',
      '5% volatility, grade D, fee 0.100%',
      '5% volatility, grade A, fee 0.010%',
    ]);
  });

  it('pauses with LP exits open when the feed is stale and refreshed', () => {
    expect(summaries('freeze')?.[1]).toBe('grade C, fee 0.031%, swaps paused, LP exits open');
  });

  it('says A is pending for five days in the calm', () => {
    const calm = steps.find((s) => s.id === 'storm')?.frames[1]?.props.pending;
    expect(calm).toEqual({ letter: 'A', percent: '0.010%', remaining: '5 days' });
  });
});
