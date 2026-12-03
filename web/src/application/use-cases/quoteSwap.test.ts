import { describe, expect, it } from 'vitest';
import { BASKET, NOW, USDG, createFakePorts, createFakeRisk, createFakeSeat, createFakeTrade, sampleQuote, sampleRisk, sampleSeat } from '../testing/fakes';
import { NotEnoughLiquidity } from '../ports/trade';
import { quoteSwap } from './quoteSwap';

const request = { basket: BASKET, side: 'buy', amountIn: 1_000_000_000n } as const;
const MANAGER = '0x0000000000000000000000000000000000000aaa';

describe('quoteSwap', () => {
  it('sends the grade fee to the LPs on the input when unseated', async () => {
    const result = await quoteSwap(createFakePorts(), request);
    expect(result).toMatchObject({ status: 'ok', feePips: 310, lpFeePips: 310, feeTo: 'lps', feeAmount: 310_000n, feeToken: USDG, thinLiquidity: false });
  });

  it('sends the whole fee to the seat holder and zeroes the LP fee when seated', async () => {
    const seat = createFakeSeat();
    seat.seat.set({ ...sampleSeat, manager: MANAGER });
    const result = await quoteSwap(createFakePorts({ seat }), request);
    expect(result).toMatchObject({ status: 'ok', feeTo: 'seatHolder', lpFeePips: 0, feePips: 310 });
    expect(result.status === 'ok' && result.feeToken).toBe(sampleQuote.tokenOut);
  });

  it('is blocked while the basket is frozen', async () => {
    const risk = createFakeRisk();
    risk.risk.set({ ...sampleRisk, onchain: { notch: 7, frozen: true }, now: NOW, lastDay: 0, marketSamples: 0 });
    expect(await quoteSwap(createFakePorts({ risk }), request)).toEqual({ status: 'blocked', reason: 'frozen' });
  });

  it('is blocked on liquidity when the pool cannot fill the size, and rethrows other failures', async () => {
    const short = { ...createFakeTrade(), quote: async () => Promise.reject(new NotEnoughLiquidity()) };
    expect(await quoteSwap(createFakePorts({ trade: short }), request)).toEqual({ status: 'blocked', reason: 'liquidity' });
    const down = { ...createFakeTrade(), quote: async () => Promise.reject(new Error('offline')) };
    await expect(quoteSwap(createFakePorts({ trade: down }), request)).rejects.toThrow('offline');
  });

  it('flags thin liquidity when the pool pays far below spot', async () => {
    const trade = { ...createFakeTrade(), quote: async () => ({ ...sampleQuote, amountOut: sampleQuote.spotAmountOut / 2n }) };
    expect(await quoteSwap(createFakePorts({ trade }), request)).toMatchObject({ thinLiquidity: true, impactBps: 5000n });
  });
});
