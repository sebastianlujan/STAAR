import { describe, expect, it } from 'vitest';
import { positionItemOf } from './positionView';

describe('positionItemOf', () => {
  const position = { tokenId: 42n, liquidity: 1_234_000_000n, tickLower: -60, tickUpper: 120 };

  it('describes an in-range position', () => {
    expect(positionItemOf(position, 0)).toEqual({ id: '42', liquidity: '1.23B', range: 'Ticks -60 to 120', inRange: true });
  });

  it('flags a position the price has left, upper bound excluded', () => {
    expect(positionItemOf(position, 120).inRange).toBe(false);
    expect(positionItemOf(position, -61).inRange).toBe(false);
  });
});
