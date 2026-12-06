import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HookLifecycle } from './HookLifecycle';
import { HOOK_ITEMS } from '../hookItems';

describe('HookLifecycle', () => {
  it('anchors plate IV and every callback as a native details node', () => {
    const html = renderToStaticMarkup(<HookLifecycle />);
    expect(html).toContain('id="plate-4"');
    for (const { id } of HOOK_ITEMS) expect(html).toContain(`<details id="${id}"`);
    expect(html.match(/<summary/g)).toHaveLength(HOOK_ITEMS.length);
  });

  it('names the permissions the hook declares and never claims liquidity is unhooked', () => {
    const html = renderToStaticMarkup(<HookLifecycle />);
    for (const name of ['beforeInitialize', 'beforeAddLiquidity', 'beforeRemoveLiquidity', 'beforeSwap', 'afterSwap']) expect(html).toContain(name);
    expect(html).not.toMatch(/not hooked/i);
    expect(html).not.toMatch(/manager fee/i);
  });
});
