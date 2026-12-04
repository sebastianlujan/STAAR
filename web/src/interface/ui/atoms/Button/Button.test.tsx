import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('renders primary by default as an enabled button', () => {
    const html = renderToStaticMarkup(<Button>Buy</Button>);
    expect(html).toContain('<button');
    expect(html).toContain('data-variant="primary"');
    expect(html).toContain('type="button"');
    expect(html).not.toContain('disabled');
  });

  it('renders the ghost variant', () => {
    expect(renderToStaticMarkup(<Button variant="ghost">Cancel</Button>)).toContain('data-variant="ghost"');
  });

  it('disables the control', () => {
    expect(renderToStaticMarkup(<Button disabled>Buy</Button>)).toContain('disabled');
  });

  it('disables and marks busy while loading', () => {
    const html = renderToStaticMarkup(<Button loading>Buy</Button>);
    expect(html).toContain('disabled');
    expect(html).toContain('aria-busy="true"');
  });
});
