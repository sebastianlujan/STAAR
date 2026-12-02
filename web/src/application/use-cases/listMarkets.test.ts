import { describe, expect, it } from 'vitest';
import { BASKET_REF, createFakePorts, sampleRisk, sampleSeat } from '../testing/fakes';
import { ILLUSTRATIVE_BASKETS, listMarkets } from './listMarkets';

describe('listMarkets', () => {
  it('builds a basket row from the ports and appends the illustrative ones', async () => {
    const rows = await listMarkets(createFakePorts());
    expect(rows[0]).toMatchObject({ kind: 'basket', address: BASKET_REF.address, symbol: 'TECH', feeTo: 'lps' });
    expect(rows.slice(1)).toEqual(ILLUSTRATIVE_BASKETS.map((symbol) => ({ kind: 'illustrative', symbol })));
  });

  it('reports a seated basket as paying its seat holder', async () => {
    const ports = createFakePorts();
    ports.seat.readSeat = async () => ({ ...sampleSeat, manager: '0x0000000000000000000000000000000000000c01' });
    expect((await listMarkets(ports))[0]).toMatchObject({ feeTo: 'seatHolder' });
  });

  it('turns a failing read into an unreadable row', async () => {
    const ports = createFakePorts();
    ports.risk.readRisk = async () => Promise.reject(new Error('rpc down'));
    expect((await listMarkets(ports))[0]).toMatchObject({ kind: 'unreadable', symbol: 'TECH' });
  });

  it('reads the fee from the on-chain notch', async () => {
    const ports = createFakePorts();
    ports.risk.readRisk = async () => ({ ...sampleRisk, onchain: { notch: 10, frozen: false } });
    expect((await listMarkets(ports))[0]).toMatchObject({ feePips: 1004 });
  });
});
