import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatusPill, type StatusState } from './StatusPill';

describe('StatusPill', () => {
  it('renders one text label per state', () => {
    const cases: [StatusState, string][] = [
      ['live', 'Live'],
      ['freezing', 'Freezing'],
      ['frozen', 'Paused'],
      ['cleared', 'Cleared'],
    ];
    for (const [state, text] of cases) {
      const html = renderToStaticMarkup(<StatusPill state={state} />);
      expect(html).toContain(`data-state="${state}"`);
      expect(html).toContain(text);
    }
  });
});
