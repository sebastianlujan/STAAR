import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OverlayToggles } from './OverlayToggles';

describe('OverlayToggles', () => {
  it('shows pressed state and disables a toggle that is not available yet', () => {
    const html = renderToStaticMarkup(
      <OverlayToggles
        toggles={[
          { id: 'index', label: 'Rebased to 100', on: true },
          { id: 'constituents', label: 'Constituents', on: false, disabled: true, note: 'Coming soon' },
        ]}
        onToggle={() => undefined}
      />,
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toMatch(/disabled=""[^>]*>Constituents<small>Coming soon/);
  });
});
