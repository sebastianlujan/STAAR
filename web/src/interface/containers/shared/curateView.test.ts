import { describe, expect, it } from 'vitest';
import { listCurate } from '../../../application/use-cases/listCurate';
import { createFakePorts } from '../../../application/testing/fakes';
import { pickedRow, seatOptionsOf } from './curateView';

describe('basket selector', () => {
  it('labels each seat by symbol and display name, and falls back to the first seat', async () => {
    const [tech] = await listCurate(createFakePorts());
    if (tech === undefined) throw new Error('no seat');
    const other = { ...tech, address: '0x0000000000000000000000000000000000000b02' as const, symbol: 'ODD' };
    const rows = [tech, other];
    expect(seatOptionsOf(rows)).toEqual([
      { value: tech.address, label: 'TECH · Technology' },
      { value: other.address, label: 'ODD' },
    ]);
    expect(pickedRow(rows, other.address)).toBe(other);
    expect(pickedRow(rows, null)).toBe(tech);
    expect(pickedRow(rows, '0x0000000000000000000000000000000000000bad')).toBe(tech);
    expect(pickedRow(rows, other.address.toUpperCase().replace('0X', '0x'))).toBe(other);
    expect(pickedRow([], null)).toBeUndefined();
  });
});
