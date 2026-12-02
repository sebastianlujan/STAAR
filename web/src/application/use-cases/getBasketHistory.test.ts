import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { BASKET, NOW, createFakePorts } from '../testing/fakes';
import { getBasketHistory } from './getBasketHistory';

const raw = [
  { t: NOW - 100, navWad: 110n * WAD },
  { t: NOW - 300, navWad: 100n * WAD },
  { t: NOW - 100, navWad: 111n * WAD },
  { t: NOW, navWad: 90n * WAD },
];
const fakes = () => {
  const ports = createFakePorts();
  ports.marketData.history = async () => ({ points: raw, startsAt: NOW - 300, truncated: true, step: true });
  return ports;
};

describe('getBasketHistory', () => {
  it('orders the points, drops repeated times and normalizes to 100 at the start', async () => {
    const view = await getBasketHistory(fakes(), BASKET, '1D', new AbortController().signal);
    expect(view.points.map((p) => p.index)).toEqual([100, 110, 90]);
    expect(view.points.map((p) => p.usd)).toEqual([100, 110, 90]);
    expect(view.points[1]?.changeWad).toBe(WAD / 10n);
    expect(view).toMatchObject({ range: '1D', step: true, truncated: true });
  });

  it('returns an empty series for an empty history', async () => {
    const ports = createFakePorts();
    ports.marketData.history = async () => ({ points: [], startsAt: NOW, truncated: false, step: false });
    expect((await getBasketHistory(ports, BASKET, '1W', new AbortController().signal)).points).toEqual([]);
  });

  it('rejects with an abort error when cancelled before the history arrives', async () => {
    const ports = createFakePorts();
    ports.marketData.history = () => new Promise(() => undefined);
    const controller = new AbortController();
    const pending = getBasketHistory(ports, BASKET, '1M', controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('does not start when already cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(getBasketHistory(fakes(), BASKET, '1D', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});
