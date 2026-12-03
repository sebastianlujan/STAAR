import { describe, expect, it } from 'vitest';
import { BASKET, BASKET_REF, NOW, createFakePorts, sampleSeat } from '../testing/fakes';
import { listEarn } from './listEarn';

const withBasket = (seat = sampleSeat) => {
  const ports = createFakePorts();
  ports.marketData.listBaskets = async () => [BASKET_REF];
  ports.seat.readSeat = async () => seat;
  return ports;
};

describe('listEarn', () => {
  it('earns swap fees and no rent while unseated', async () => {
    const [row] = await listEarn(withBasket());
    expect(row?.seated).toBe(false);
    expect(row?.lpFeePips).toBe(row?.gradeFeePips);
    expect(row?.rent).toBeNull();
    expect(row?.navWad).toBe(900n * 10n ** 18n);
  });

  it('keeps the pool when its NAV cannot be read', async () => {
    const ports = withBasket();
    ports.marketData.readNav = async () => Promise.reject(new Error('no feed'));
    const [row] = await listEarn(ports);
    expect(row?.navWad).toBeNull();
  });

  it('zeroes the LP fee and carries the rent while seated', async () => {
    const seat = { ...sampleSeat, manager: BASKET, term: { manager: BASKET, end: NOW + 100 }, rent: { amount: 10_000_000n, donated: 0n, carry: 0n, lastDrip: NOW } };
    const [row] = await listEarn(withBasket(seat));
    expect(row?.lpFeePips).toBe(0);
    expect(row?.rent).toEqual({ perDay: 10_000_000n, termEnd: NOW + 100 });
  });

  it('skips a basket whose pool cannot be read', async () => {
    const ports = withBasket();
    ports.pool.readPool = async () => Promise.reject(new Error('no pool'));
    expect(await listEarn(ports)).toEqual([]);
  });
});
