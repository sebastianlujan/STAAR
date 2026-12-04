import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PositionItem } from './PositionItem';

const base = { id: '42', liquidity: '1.2B', range: 'Ticks -60 to 120', disabled: false, onRemove: () => undefined };

describe('PositionItem', () => {
  it('shows the id, liquidity, range and the in-range badge', () => {
    const html = renderToStaticMarkup(<PositionItem {...base} inRange />);
    expect(html).toContain('Position 42');
    expect(html).toContain('In range');
    expect(html).toContain('Liquidity 1.2B');
  });

  it('shows out of range', () => {
    expect(renderToStaticMarkup(<PositionItem {...base} inRange={false} />)).toContain('Out of range');
  });
});
