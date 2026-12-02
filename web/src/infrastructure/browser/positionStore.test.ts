import { describe, expect, it } from 'vitest';
import { createMemoryStorage, createPositionStore } from './positionStore';

const [alice, bob] = ['0xA1', '0xB2'] as const;
const ADDRESS = (a: string) => a as `0x${string}`;

describe('position store', () => {
  it('keeps ids per account and chain without duplicates', () => {
    const store = createPositionStore(createMemoryStorage());
    store.add(1, ADDRESS(alice), 7n);
    store.add(1, ADDRESS(alice), 7n);
    store.add(1, ADDRESS(alice), 9n);
    store.add(2, ADDRESS(alice), 3n);
    expect(store.read(1, ADDRESS(alice))).toEqual([7n, 9n]);
    expect(store.read(2, ADDRESS(alice))).toEqual([3n]);
    expect(store.read(1, ADDRESS(bob))).toEqual([]);
    expect(store.read(1, ADDRESS(alice.toLowerCase()))).toEqual([7n, 9n]);
  });

  it('ignores corrupt storage', () => {
    const storage = createMemoryStorage();
    storage.setItem('starr:positions:v1:1:0xa1', '{"x":1}');
    expect(createPositionStore(storage).read(1, ADDRESS(alice))).toEqual([]);
    storage.setItem('starr:positions:v1:1:0xa1', 'nope');
    expect(createPositionStore(storage).read(1, ADDRESS(alice))).toEqual([]);
  });
});
