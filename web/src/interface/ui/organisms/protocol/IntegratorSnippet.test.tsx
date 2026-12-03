import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IntegratorSnippet } from './IntegratorSnippet';

describe('IntegratorSnippet', () => {
  it('shows the code with a copy button', () => {
    const html = renderToStaticMarkup(<IntegratorSnippet symbol="TECH" code="const x = 1;" />);
    expect(html).toContain('const x = 1;');
    expect(html).toContain('aria-label="Copy snippet"');
  });

  it('says so in demo mode', () => {
    expect(renderToStaticMarkup(<IntegratorSnippet symbol="TECH" code={null} />)).toContain('Demo data');
  });
});
