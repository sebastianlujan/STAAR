import { decodeFunctionData, parseAbi } from 'viem';
import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { createForkClient } from './client';
import { createForkFactory, findBasketSalt, planCreate, predictBasket } from './factory';
import { CONNECTED, createRecordingWallet } from './testing/recordingWallet';
import { FACTORY, HIGH_QUOTE, HOOK, MANAGER, NVDA, ORACLE, SPY, createWorldChain } from './testing/world';

// eth_call of createBasket('Test Basket', 'TEST', [QQQ, NVDA], [1e18, 2e18], salt, 0) on the 466399 fork's factory
const LIVE = {
  factory: '0x300b8E22c3dB995b985840Cf2d3B17F16409bc59',
  creator: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
  initCodeHash: '0xcc3efa8e9bc46892248f345a51f503ed20bcf9880d8e2957d69564d13263a4d6',
  usdg: '0x5fc5360d0400a0fd4f2af552add042d716f1d168',
} as const;
const abi = parseAbi([
  'function createBasket(string name, string symbol, address[] legs, uint256[] units, bytes32 salt, address predecessor)',
  'function initialize((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key, uint160 sqrtPriceX96)',
  'function poke(address basket)',
]);

describe('basket salt search', () => {
  it('predicts the address the deployed factory returns for a salt, above-quote ones included', () => {
    const at = (salt: bigint) => predictBasket(LIVE.factory, LIVE.creator, salt, LIVE.initCodeHash).toLowerCase();
    expect([0n, 1n, 2n].map(at)).toEqual(['0xa67ff4abeecb0c9c0c595f470feacecae19daa7e', '0x328af220d2ed8f68083d93bd2d0680a386286a7b', '0x0c62b79f843ebeea3bc173cd2653f4f6606d2c69']);
  });

  it('walks up from a salt to the first basket below the quote, like Deploy._basketSalt', () => {
    expect(findBasketSalt(LIVE.factory, LIVE.creator, LIVE.initCodeHash, LIVE.usdg)).toEqual({ salt: 1n, basket: '0x328Af220D2ED8F68083d93bD2d0680a386286A7b' });
    expect(findBasketSalt(LIVE.factory, LIVE.creator, LIVE.initCodeHash, LIVE.usdg, 3n).salt).toBe(5n);
    expect(() => findBasketSalt(LIVE.factory, LIVE.creator, LIVE.initCodeHash, '0x0000000000000000000000000000000000000001')).toThrow();
  });
});

describe('create plan', () => {
  it('creates, initializes the pool on the hook at the given price, then pokes the new basket', () => {
    const key = { currency0: SPY, currency1: HIGH_QUOTE, fee: 0x800000, tickSpacing: 60, hooks: HOOK };
    const steps = planCreate({ factory: FACTORY, poolManager: MANAGER, oracle: ORACLE, key, name: 'N', symbol: 'S', legs: [NVDA], units: [WAD], salt: 7n, sqrtPriceX96: 99n });
    expect(steps.map((tx) => tx.to)).toEqual([FACTORY, MANAGER, ORACLE]);
    const [create, init, poke] = steps.map((tx) => decodeFunctionData({ abi, data: tx.data }));
    expect(create?.args).toEqual(['N', 'S', [NVDA], [WAD], `0x${'7'.padStart(64, '0')}`, '0x0000000000000000000000000000000000000000']);
    expect(init?.args).toEqual([key, 99n]);
    expect(poke?.args).toEqual([SPY]);
  });
});

describe('fork factory port', () => {
  const build = (state = CONNECTED) => {
    const { wallet, sent } = createRecordingWallet(state);
    const client = createForkClient(createWorldChain().transport);
    return { sent, port: createForkFactory({ client, wallet, factory: FACTORY, oracle: ORACLE, hook: HOOK, poolManager: MANAGER }) };
  };

  it('lists the registry with feed prices', async () => {
    const assets = await build().port.listAssets();
    expect(assets.map((a) => [a.token.symbol, a.priceWad])).toEqual([['SPY', 500n * WAD], ['NVDA', 150n * WAD]]);
  });

  it('sends the three steps to a basket below the quote, and nothing without a signer', async () => {
    const { port, sent } = build();
    expect(port.capability('create')).toBe('live');
    expect((await port.createBasket([SPY, NVDA], [WAD, WAD], 'N', 'S')).kind).toBe('sent');
    const basket = decodeFunctionData({ abi, data: sent[2]?.data ?? '0x' }).args[0] as string;
    expect([sent.length, BigInt(basket) < BigInt(HIGH_QUOTE)]).toEqual([3, true]);
    const idle = build({ kind: 'disconnected' });
    expect([idle.port.capability('create'), (await idle.port.createBasket([SPY], [WAD], 'N', 'S')).kind]).toEqual(['preview', 'unavailable']);
  });
});
