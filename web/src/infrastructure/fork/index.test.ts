import { encodeAbiParameters, keccak256 } from 'viem';
import { describe, expect, it } from 'vitest';
import type { Address, Hex } from '../../domain/types';
import { parseConfig } from '../config';
import { createForkAdapters } from '.';
import { createFakeChain, type Call } from './testing/fakeChain';
import { BASKET, FACTORY, HOOK, ORACLE, USDG, addr, worldOf } from './testing/world';

const MEGA = addr(0xb02);
const SEAT = addr(0x5ea);
const KEY_TYPES = [{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }] as const;
const poolIdOf = (basket: Address): Hex => keccak256(encodeAbiParameters(KEY_TYPES, [basket, USDG, 0x800000, 60, HOOK]));
const raw = {
  chainId: 466399,
  chainName: 'fork',
  rpc: '/rpc',
  faucet: addr(1),
  tokens: { USDG, legs: [{ symbol: 'QQQ', address: addr(3) }] },
  periphery: { poolManager: addr(4), positionManager: addr(5), universalRouter: addr(6), permit2: addr(7), v4Quoter: addr(8), stateView: addr(9) },
  oracle: ORACLE,
  factory: FACTORY,
  baskets: [
    { symbol: 'TECH', name: 'STARR Tech Basket', vault: BASKET, hook: HOOK, seat: SEAT, poolId: poolIdOf(BASKET) },
    { symbol: 'MEGA', name: 'STARR Megacaps Basket', vault: MEGA, hook: HOOK, seat: SEAT, poolId: poolIdOf(MEGA) },
  ],
};

function build() {
  const parsed = parseConfig(raw);
  if (!parsed.ok) throw new Error(parsed.error);
  const world = worldOf();
  const calls: Call[] = [];
  const chain = createFakeChain({
    ...world,
    answer: (call) => {
      calls.push(call);
      const first = String(call.args[0]).toLowerCase();
      if (call.functionName === 'poolKeyOf' && first === MEGA) return { currency0: MEGA, currency1: USDG, fee: 0x800000, tickSpacing: 60, hooks: HOOK };
      if (call.functionName === 'symbol' && call.to.toLowerCase() === MEGA) return 'MEGA';
      if (call.functionName === 'basketCount') return 2n;
      if (call.functionName === 'basketAt') return call.args[0] === 0n ? BASKET : MEGA;
      return world.answer(call);
    },
  });
  const adapters = createForkAdapters(parsed.config, { origin: 'https://starr.test', fetch, ethereum: undefined }, chain.transport);
  const of = (functionName: string) => calls.filter((c) => c.functionName === functionName);
  return { ...adapters, of };
}

const lowered = (values: readonly unknown[]) => [...new Set(values.map((v) => String(v).toLowerCase()))];

describe('createForkAdapters', () => {
  it('wires claimOwed live now the vault ships claim(address,address)', () => {
    const { ports, dispose } = build();
    expect(ports.trade.capability('claimOwed')).toBe('preview');
    dispose();
  });

  it('lists every basket the factory holds', async () => {
    const { ports } = build();
    expect((await ports.marketData.listBaskets()).map((b) => b.symbol)).toEqual(['TECH', 'MEGA']);
  });

  it('routes reads for the second basket to the singleton hook and seat, keyed by that basket', async () => {
    const { ports, of } = build();
    const pool = await ports.pool.readPool(MEGA);
    expect(pool.poolId).toBe(poolIdOf(MEGA));
    expect(pool.currencies[0].symbol).toBe('MEGA');
    expect((await ports.risk.readRisk(MEGA)).basket).toBe(MEGA);
    expect((await ports.seat.readSeat(MEGA)).basket).toBe(MEGA);
    expect(lowered(of('poolKeyOf').map((c) => c.args[0]))).toEqual([MEGA]);
    expect(lowered(of('riskOf').map((c) => c.args[0]))).toEqual([MEGA]);
    expect(lowered(of('manager').map((c) => c.args[0]))).toEqual([MEGA]);
    expect(lowered([...of('poolKeyOf'), ...of('feeByNotch')].map((c) => c.to))).toEqual([HOOK]);
    expect(lowered(of('manager').map((c) => c.to))).toEqual([SEAT]);
  });

  it('checks each basket against its own pool id in the config', async () => {
    const { ports } = build();
    expect((await ports.trade.quote({ basket: BASKET, side: 'buy', amountIn: 10n })).tokenOut.symbol).toBe('TECH');
    expect((await ports.trade.quote({ basket: MEGA, side: 'buy', amountIn: 10n })).tokenOut.symbol).toBe('MEGA');
  });
});
