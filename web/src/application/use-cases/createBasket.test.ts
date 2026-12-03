import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { createFakeFactory } from '../testing/fakes';
import { createBasket } from './createBasket';

const QQQ = '0x0000000000000000000000000000000000000a01';

describe('createBasket', () => {
  it('sends a valid draft with trimmed names, legs and units in order', async () => {
    const factory = createFakeFactory({ create: 'live' }, { kind: 'simulated' });
    expect(await createBasket(factory, { name: ' Mine ', symbol: ' MINE', legs: [{ token: QQQ, units: 2n * WAD }] })).toEqual({ kind: 'simulated' });
    expect(factory.calls).toEqual([[[QQQ], [2n * WAD], 'Mine', 'MINE']]);
  });

  it('rejects an invalid draft without calling the factory', async () => {
    const factory = createFakeFactory({ create: 'live' });
    const result = await createBasket(factory, { name: '', symbol: 'X', legs: [{ token: '0x0000000000000000000000000000000000000bad', units: 0n }] });
    expect(result).toEqual({ kind: 'rejected', error: { kind: 'invalid', detail: 'zero-units, unlisted-leg, no-name' } });
    expect(factory.calls).toEqual([]);
  });
});
