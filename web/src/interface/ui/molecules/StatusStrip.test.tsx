import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatusStrip } from './StatusStrip';

describe('StatusStrip', () => {
  it('reads all clear when swaps are open and the grade is fresh', () => {
    const html = renderToStaticMarkup(<StatusStrip swapsOpen gradeFresh />);
    expect(html).toMatch(/Swaps open.*Exits open.*Grade fresh/);
    expect(html).not.toMatch(/data-tone="(paused|wait)"/);
  });

  it('pauses swaps but keeps exits open, and flags a stale grade', () => {
    const html = renderToStaticMarkup(<StatusStrip swapsOpen={false} gradeFresh={false} />);
    expect(html).toMatch(/data-tone="paused">.*?Swaps paused/);
    expect(html).toMatch(/data-tone="ok">.*?Exits open/);
    expect(html).toMatch(/data-tone="wait">.*?Grade stale/);
  });
});
