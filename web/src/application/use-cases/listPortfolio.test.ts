import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { BASKET, BASKET_REF, createFakePorts, samplePool, sampleQuote } from '../testing/fakes';
import { listPortfolio } from './listPortfolio';

const OWNER = '0x00000000000000000000000000000000000000a1';
const SPY = { address: '0x0000000000000000000000000000000000000a01', symbol: 'SPY', decimals: 18 } as const;
const NVDA = { address: '0x0000000000000000000000000000000000000a02', symbol: 'NVDA', decimals: 18 } as const;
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

  it('lists only the legs the vault owes', async () => {
    const ports = createFakePorts();
    ports.marketData.listBaskets = async () => [{ ...BASKET_REF, legs: [{ token: SPY, units: WAD }, { token: NVDA, units: WAD }] }];
    ports.trade.owedOf = async (_basket, token) => (token === SPY.address ? 4n : 0n);
    expect((await listPortfolio(ports, OWNER, [])).owed).toEqual([{ basket: BASKET, symbol: 'TECH', token: SPY, amount: 4n }]);
  });

  it('keeps the seat refund and each fee claim once across baskets', async () => {
    const ports = createFakePorts();
    ports.marketData.listBaskets = async () => [BASKET_REF, { ...BASKET_REF, address: '0x0000000000000000000000000000000000000b02' }];
    ports.seat.readAccount = async () => ({ refund: 25n, claims: [0n, 9n], operatorSet: true });
    const { refund, feeClaims } = await listPortfolio(ports, OWNER, []);
    expect(refund).toEqual({ token: samplePool.currencies[1], amount: 25n });
    expect(feeClaims).toEqual([{ token: samplePool.currencies[1], amount: 9n }]);
  });

  it('has nothing to collect when the seat reads are empty', async () => {
    const { owed, refund, feeClaims } = await listPortfolio(createFakePorts(), OWNER, []);
    expect([owed, refund, feeClaims]).toEqual([[], null, []]);
  });
});
