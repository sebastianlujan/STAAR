import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MoneyFlow, flowOf } from './MoneyFlow';

const edges = (symbol: string, seated: boolean) => flowOf(symbol, seated).lanes.map((lane) => lane.map((step) => ('node' in step ? step.node : `-${step.edge}->`)).join(' '));

describe('MoneyFlow', () => {
  it('sends the fee to the LPs while unseated', () => {
    expect(edges('TECH', false)).toEqual(['You -USDG-> Pool -TECH-> You', 'Pool -fee-> LPs']);
  });

  it('sends the fee to the seat holder and rent to the LPs while seated', () => {
    expect(edges('TECH', true)).toEqual(['You -USDG-> Pool -TECH-> You', 'Pool -fee-> Seat holder -rent-> LPs']);
  });

  it('describes the flow in words and hides the drawing from screen readers', () => {
    const html = renderToStaticMarkup(<MoneyFlow symbol="TECH" seated />);
    expect(html).toContain('You pay USDG to the pool and receive TECH. Seated: the seat holder collects the swap fee and pays rent to the LPs.');
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(2);
  });
});
