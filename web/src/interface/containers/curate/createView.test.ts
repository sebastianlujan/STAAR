import { describe, expect, it } from 'vitest';
import type { ListedAsset } from '../../../domain/create';
import { WAD } from '../../../domain/wad';
import { createViewOf, type CreateInput } from './createView';

const QQQ = '0x0000000000000000000000000000000000000a01';
const NVDA = '0x0000000000000000000000000000000000000a02';
const assets: ListedAsset[] = [
  { token: { address: QQQ, symbol: 'QQQ', decimals: 18 }, priceWad: 500n * WAD },
  { token: { address: NVDA, symbol: 'NVDA', decimals: 18 }, priceWad: 150n * WAD },
];
const input: CreateInput = { assets, query: '', picked: [{ token: QQQ, units: '1' }, { token: NVDA, units: '2.5' }], name: 'Mine', symbol: 'MINE', gate: 'live', simulated: false };

describe('createViewOf', () => {
  it('previews NAV from the units typed and the listed prices', () => {
    const view = createViewOf(input);
    expect(view.nav).toBe('$875 per share');
    expect(view.draft.legs.map((l) => l.units)).toEqual([WAD, (5n * WAD) / 2n]);
    expect(view.legs.map((l) => [l.symbol, l.units])).toEqual([['QQQ', '1'], ['NVDA', '2.5']]);
  });

  it('offers only listed assets not yet picked, filtered by the search', () => {
    expect(createViewOf({ ...input, picked: [] }).options.map((o) => o.symbol)).toEqual(['QQQ', 'NVDA']);
    expect(createViewOf({ ...input, picked: [], query: ' nvd' }).options.map((o) => o.symbol)).toEqual(['NVDA']);
    expect(createViewOf({ ...input, picked: [], query: 'Invesco' }).options.map((o) => o.symbol)).toEqual(['QQQ']);
    expect(createViewOf(input).options).toEqual([]);
  });

  it('labels the CTA by source and blocks it on the gate first, then on the first issue', () => {
    expect(createViewOf(input).cta).toEqual({ label: 'Create basket', reason: null, disabled: false });
    expect(createViewOf({ ...input, simulated: true }).cta.label).toBe('Simulate create');
    expect(createViewOf({ ...input, gate: 'connect', name: '' }).cta.reason).toBe('Connect a wallet on the fork to create');
    expect(createViewOf({ ...input, picked: [{ token: QQQ, units: 'abc' }] }).cta).toMatchObject({ disabled: true, reason: 'Every leg needs units above zero' });
    expect(createViewOf({ ...input, picked: [] })).toMatchObject({ nav: 'Add legs with prices to see the basket value', cta: { reason: 'Add at least one leg' } });
  });
});
