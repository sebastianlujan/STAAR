import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StoryStage, type StoryStageStep } from './StoryStage';

const steps: StoryStageStep[] = [
  { id: 'a', title: 'First', body: 'one', frames: [{ label: 'Only', summary: 'x', props: { vol: '10%' } }] },
  { id: 'b', title: 'Second', body: 'two', frames: [{ label: 'Early', summary: 'y', props: { vol: '20%' } }, { label: 'Late', summary: 'z', props: { vol: '30%' } }] },
];
const render = (step: number, frame = 0) => renderToStaticMarkup(<StoryStage steps={steps} step={step} frame={frame} onStep={() => undefined} onFrame={() => undefined} />);

describe('StoryStage', () => {
  it('shows the active step with one dot per step and no live region', () => {
    const html = render(0);
    expect(html).toContain('<h3');
    expect(html).toContain('First');
    expect(html).toContain('Step 1 of 2');
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).not.toContain('aria-live');
  });

  it('offers a moment button for each frame only when a step has several', () => {
    expect(render(0)).not.toContain('aria-pressed');
    const html = render(1, 1);
    expect(html.match(/aria-pressed/g)).toHaveLength(2);
    expect(html).toContain('30%');
  });

  it('keeps a static list of every step for reduced motion', () => {
    const html = render(0);
    expect(html).toContain('Second');
    expect(html).toContain('Late: z');
  });
});
