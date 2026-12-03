import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TicketShell } from './TicketShell';

describe('TicketShell', () => {
  it('exposes the sheet handle state, the side and the frozen frost', () => {
    const html = renderToStaticMarkup(
      <TicketShell tone="copper" label="Short TECH" tabs={null} frozen open onToggle={() => undefined}>
        body
      </TicketShell>,
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('data-tone="copper"');
    expect(html).toContain('data-frozen="true"');
  });
});
