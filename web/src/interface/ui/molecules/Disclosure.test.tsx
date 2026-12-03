import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Disclosure } from './Disclosure';

describe('Disclosure', () => {
  it('starts closed with the title as a heading inside the summary', () => {
    const html = renderToStaticMarkup(<Disclosure title="Contracts">body</Disclosure>);
    expect(html).toMatch(/^<details[^>]*><summary[^>]*><h2[^>]*>Contracts<\/h2><\/summary>/);
    expect(html).not.toContain(' open');
    expect(html).toContain('body');
  });
});
