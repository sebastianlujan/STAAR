import { describe, expect, it } from 'vitest';
import { isInRange, liquidityForAmounts, mintedTokenId, positionRange, rangeAround, sqrtRatioAtTick } from './liquidity';

const Q96 = 1n << 96n;

describe('sqrtRatioAtTick', () => {
  it('matches the Uniswap TickMath vectors', () => {
    expect(sqrtRatioAtTick(0)).toBe(Q96);
    expect(sqrtRatioAtTick(1)).toBe(79232123823359799118286999568n);
    expect(sqrtRatioAtTick(-1)).toBe(79224201403219477170569942574n);
    expect(sqrtRatioAtTick(-887272)).toBe(4295128739n);
    expect(sqrtRatioAtTick(887272)).toBe(1461446703485210103287273052203988822378723970342n);
  });
});

describe('liquidityForAmounts', () => {
  it('uses only token0 below the range and only token1 above it', () => {
    expect(liquidityForAmounts(sqrtRatioAtTick(-700), -600, 600, 1_000_000n, 0n)).toBeGreaterThan(0n);
    expect(liquidityForAmounts(sqrtRatioAtTick(-700), -600, 600, 0n, 1_000_000n)).toBe(0n);
    expect(liquidityForAmounts(sqrtRatioAtTick(700), -600, 600, 0n, 1_000_000n)).toBeGreaterThan(0n);
    expect(liquidityForAmounts(sqrtRatioAtTick(700), -600, 600, 1_000_000n, 0n)).toBe(0n);
  });

  it('takes the scarcer side when the price is inside the range', () => {
    const both = liquidityForAmounts(Q96, -600, 600, 1_000_000n, 1_000_000n);
    expect(liquidityForAmounts(Q96, -600, 600, 1_000_000n, 0n)).toBe(0n);
    expect(liquidityForAmounts(Q96, -600, 600, 10_000_000n, 1_000_000n)).toBe(both);
  });
});

describe('isInRange', () => {
  it('includes the lower tick and excludes the upper', () => {
    expect([isInRange(-600, -600, 600), isInRange(600, -600, 600), isInRange(0, -600, 600)]).toEqual([true, false, true]);
  });
});

describe('rangeAround', () => {
  it('brackets the current tick on tick spacing multiples', () => {
    expect(rangeAround(-1, 60, 2)).toEqual({ tickLower: -180, tickUpper: 120 });
    const { tickLower, tickUpper } = rangeAround(95, 60, 10);
    expect(isInRange(95, tickLower, tickUpper)).toBe(true);
  });

  it('stays inside the tick bounds for the full range', () => {
    const { tickLower, tickUpper } = rangeAround(0, 60, null);
    expect([tickLower % 60 === 0, tickUpper % 60 === 0, tickUpper > 887_000, -tickLower > 887_000]).toEqual([true, true, true, true]);
    expect(tickUpper).toBeLessThanOrEqual(887_272);
  });
});

describe('mintedTokenId', () => {
  const manager = '0x58daec3116aae6d93017baaea7749052e8a04fa7';
  const transfer = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
  const zero = `0x${'0'.repeat(64)}`;
  const id = (n: bigint) => `0x${n.toString(16).padStart(64, '0')}`;

  it('reads the id of the zero-address ERC-721 transfer from the manager', () => {
    const logs = [
      { address: '0xtoken', topics: [transfer, zero, id(1n)] },
      { address: manager, topics: [transfer, id(9n), id(8n), id(7n)] },
      { address: manager.toUpperCase().replace('0X', '0x'), topics: [transfer, zero, id(9n), id(42n)] },
    ];
    expect(mintedTokenId(logs, manager)).toBe(42n);
  });

  it('is null when nothing was minted', () => {
    expect(mintedTokenId([{ address: manager, topics: [transfer, zero, id(1n)] }], manager)).toBeNull();
  });
});

describe('positionRange', () => {
  it('unpacks signed ticks from the position info', () => {
    const pack = (lower: number, upper: number) => (BigInt.asUintN(24, BigInt(upper)) << 32n) | (BigInt.asUintN(24, BigInt(lower)) << 8n) | 1n;
    expect(positionRange(pack(-120, 60))).toEqual({ tickLower: -120, tickUpper: 60 });
    expect(positionRange((7n << 56n) | pack(0, 887_220))).toEqual({ tickLower: 0, tickUpper: 887_220 });
  });
});
