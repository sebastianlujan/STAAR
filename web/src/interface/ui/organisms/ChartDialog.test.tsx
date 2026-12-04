import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChartDialog, closeOwnDialog } from './ChartDialog';

describe('ChartDialog', () => {
  it('keeps a draft open when its nested review closes, and closes only its own dialog', () => {
    const draft = new EventTarget();
    const review = new EventTarget();
    const dismissDraft = vi.fn();
    closeOwnDialog({ target: review, currentTarget: draft }, dismissDraft);
    expect(dismissDraft).not.toHaveBeenCalled();
    closeOwnDialog({ target: draft, currentTarget: draft }, dismissDraft);
    expect(dismissDraft).toHaveBeenCalledOnce();
  });
  it('renders a titled native dialog with a close button and the footnote', () => {
    const html = renderToStaticMarkup(
      <ChartDialog open={false} title="TECH price chart" note="Past oracle prices, not a forecast." onClose={() => undefined}>
        <p>chart</p>
      </ChartDialog>,
    );
    expect(html).toContain('<dialog');
    expect(html).toMatch(/<dialog[^>]*aria-labelledby="([^"]+)".*<h2 id="\1"/);
    expect(html).toContain('TECH price chart');
    expect(html).toContain('aria-label="Close full view"');
    expect(html).toContain('Past oracle prices, not a forecast.');
    expect(html).not.toContain('<p>chart</p>');
  });
});
