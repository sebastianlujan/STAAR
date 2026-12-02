import { describe, expect, it } from 'vitest';
import { BASKET, BASKET_REF, NOW, createFakePorts, sampleSeat } from '../testing/fakes';
import { listCurate } from './listCurate';

const portsWith = (seat: typeof sampleSeat) => {
  const ports = createFakePorts();
  ports.marketData.listBaskets = async () => [BASKET_REF];
  ports.seat.readSeat = async () => seat;
  return ports;
};

describe('listCurate', () => {
  it('reports an idle seat with the floor of the on-chain notch', async () => {
    const minRent = Array.from({ length: 12 }, (_, i) => BigInt(i) * 10n);
    const [row] = await listCurate(portsWith({ ...sampleSeat, minRent }));
    expect(row?.epoch).toEqual({ kind: 'idle' });
    expect(row?.floor).toEqual({ amount: 70n, source: 'pending' });
  });

  it('floors at the pool LVR rent when it exceeds the grade floor', async () => {
    const minRent = Array.from({ length: 12 }, () => 10n);
    const [row] = await listCurate(portsWith({ ...sampleSeat, minRent, lvrRent: 25n }));
    expect(row?.floor).toEqual({ amount: 25n, source: 'lvr' });
  });

  it('reports the running term and the open auction', async () => {
    const term = { manager: BASKET, end: NOW + 60 };
    expect((await listCurate(portsWith({ ...sampleSeat, term })))[0]?.epoch).toEqual({ kind: 'term', manager: BASKET, end: NOW + 60 });
    const auction = { bidder: BASKET, end: NOW + 60, amount: 5n };
    expect((await listCurate(portsWith({ ...sampleSeat, auction })))[0]?.epoch).toMatchObject({ kind: 'open', high: 5n });
  });
});
