import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StepDots } from './StepDots';

describe('StepDots', () => {
  it('renders one button per step and marks the current one', () => {
    const html = renderToStaticMarkup(<StepDots count={4} active={2} onSelect={() => undefined} />);
    expect(html.match(/<button/g)).toHaveLength(4);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Step 3 of 4"');
  });
});
