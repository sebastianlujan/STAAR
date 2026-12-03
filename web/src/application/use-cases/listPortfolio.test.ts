import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { BASKET, createFakePorts, samplePool, sampleQuote } from '../testing/fakes';
import { listPortfolio } from './listPortfolio';

const OWNER = '0x00000000000000000000000000000000000000a1';
const position = { tokenId: 7n, liquidity: 100n, tickLower: -60, tickUpper: 60 };

describe('listPortfolio', () => {
  it('values a held balance at the pool spot price', async () => {
    const ports = createFakePorts();
    ports.trade.balanceOf = async () => 2n * WAD;
    ports.trade.quote = async (request) => ({ ...sampleQuote, amountIn: request.amountIn, spotAmountOut: 1_800_000_000n });
    const { holdings } = await listPortfolio(ports, OWNER, []);
    expect(holdings).toEqual([{ basket: BASKET, symbol: 'TECH', balance: 2n * WAD, value: { amount: 1_800_000_000n, token: sampleQuote.tokenOut } }]);
  });

  it('keeps the balance without a value when the quote fails', async () => {
    const ports = createFakePorts();
    ports.trade.balanceOf = async () => WAD;
    ports.trade.quote = () => Promise.reject(new Error('no pool'));
    const { holdings } = await listPortfolio(ports, OWNER, []);
    expect(holdings[0]?.value).toBeNull();
  });

  it('leaves out zero and unreadable balances', async () => {
    const ports = createFakePorts();
    ports.trade.balanceOf = async () => 0n;
    expect((await listPortfolio(ports, OWNER, [])).holdings).toEqual([]);
    ports.trade.balanceOf = () => Promise.reject(new Error('down'));
    expect((await listPortfolio(ports, OWNER, [])).holdings).toEqual([]);
  });

  it('groups live positions with the pool tick', async () => {
    const ports = createFakePorts();
    ports.pool.readPositions = async () => [position];
    const { positions } = await listPortfolio(ports, OWNER, [7n]);
    expect(positions).toEqual([{ basket: BASKET, symbol: 'TECH', tick: samplePool.tick, positions: [position] }]);
  });

  it('skips position reads when this browser knows no ids', async () => {
    const ports = createFakePorts();
    ports.pool.readPositions = async () => [position];
    expect((await listPortfolio(ports, OWNER, [])).positions).toEqual([]);
  });
});
