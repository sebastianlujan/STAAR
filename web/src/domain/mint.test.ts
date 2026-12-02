import { expect, it } from 'vitest';
import { legAmounts } from './mint';
import { WAD } from './wad';

const token = { address: '0x0000000000000000000000000000000000000001', symbol: 'SPY', decimals: 18 } as const;

it('rounds the legs up when minting and down when redeeming', () => {
  const legs = [{ token, units: 3n }];
  expect(legAmounts(legs, WAD / 2n, 'mint')[0]?.amount).toBe(2n);
  expect(legAmounts(legs, WAD / 2n, 'redeem')[0]?.amount).toBe(1n);
});
