import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ServicesProvider, useServices } from './ServicesProvider';

function Probe() {
  return <span>{useServices().status}</span>;
}

describe('ServicesProvider', () => {
  it('starts detecting before the browser composes', () => {
    expect(renderToStaticMarkup(<ServicesProvider><Probe /></ServicesProvider>)).toBe('<span>detecting</span>');
  });

  it('throws when a component is rendered outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderToStaticMarkup(<Probe />)).toThrow('inside ServicesProvider');
  });
});
