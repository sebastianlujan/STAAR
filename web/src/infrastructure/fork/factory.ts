import { encodeAbiParameters, getContractAddress, keccak256, toHex, zeroAddress } from 'viem';
import type { TxResult } from '../../application/ports/capability';
import type { FactoryPort } from '../../application/ports/factory';
import type { TxRequest, WalletPort } from '../../application/ports/wallet';
import { navPreview, navSqrtPriceX96, type ListedAsset } from '../../domain/create';
import { priceToWad } from '../../domain/nav';
import type { Address, Hex } from '../../domain/types';
import { factoryAbi, feedAbi, hookAbi, oracleAbi } from './abi';
import { orNull, type ForkClient } from './client';
import { encodeCreateBasket, encodePoke } from './encode/starr';
import { encodeInitialize } from './encode/uniswap';
import type { PoolKey } from './poolKey';
import { guarded, signerOf } from './sendPlan';
import { createTokenReader } from './token';

const DYNAMIC_FEE_FLAG = 0x800000;
const MAX_SALT_TRIES = 10_000n;
const ZERO = /^0x0{40}$/;
const BOUND_SALT = [{ type: 'address' }, { type: 'address' }, { type: 'bytes32' }] as const;

// mirrors StarrBasketFactory.createBasket: CREATE2 from the factory with keccak256(abi.encode(caller, predecessor 0, salt))
export const predictBasket = (factory: Address, creator: Address, salt: bigint, initCodeHash: Hex): Address =>
  getContractAddress({ opcode: 'CREATE2', from: factory, bytecodeHash: initCodeHash, salt: keccak256(encodeAbiParameters(BOUND_SALT, [creator, zeroAddress, toHex(salt, { size: 32 })])) });

// the factory reverts unless the basket sorts below the quote as currency0; the same walk as Deploy._basketSalt
export function findBasketSalt(factory: Address, creator: Address, initCodeHash: Hex, quote: Address, from = 0n): { salt: bigint; basket: Address } {
  for (let salt = from; salt < from + MAX_SALT_TRIES; salt += 1n) {
    const basket = predictBasket(factory, creator, salt, initCodeHash);
    if (BigInt(basket) < BigInt(quote)) return { salt, basket };
  }
  throw new Error('no salt sorts the basket below the quote');
}

export type CreatePlan = { factory: Address; poolManager: Address; oracle: Address; key: PoolKey; name: string; symbol: string; legs: readonly Address[]; units: readonly bigint[]; salt: bigint; sqrtPriceX96: bigint };

// the Deploy and Demo scripts' sequence: create, initialize the pool at NAV on the hook, poke the first grade
export const planCreate = ({ factory, poolManager, oracle, key, salt, sqrtPriceX96, ...basket }: CreatePlan): TxRequest[] => [
  encodeCreateBasket({ factory, salt: toHex(salt, { size: 32 }), ...basket }),
  encodeInitialize(poolManager, key, sqrtPriceX96),
  encodePoke(oracle, key.currency0),
];

export type FactoryDeps = { client: ForkClient; wallet: WalletPort; factory: Address; oracle: Address; hook: Address; poolManager: Address };

export function createForkFactory({ client, wallet, factory, oracle, hook, poolManager }: FactoryDeps): FactoryPort {
  const tokenOf = createTokenReader(client);

  async function assetOf(address: Address): Promise<ListedAsset> {
    const feed = await client.readContract({ address: oracle, abi: oracleAbi, functionName: 'feedOf', args: [address] });
    const [token, decimals, round] = await Promise.all([
      tokenOf(address),
      client.readContract({ address: feed, abi: feedAbi, functionName: 'decimals' }),
      orNull(client.readContract({ address: feed, abi: feedAbi, functionName: 'latestRoundData' })),
    ]);
    const answer = round?.[1] ?? 0n;
    return { token, priceWad: answer > 0n ? priceToWad(answer, decimals) : null };
  }
  const listAssets = async () => Promise.all((await client.readContract({ address: oracle, abi: oracleAbi, functionName: 'assets' })).map(assetOf));

  async function plan(creator: Address, legs: readonly Address[], units: readonly bigint[], name: string, symbol: string): Promise<TxRequest[] | TxResult> {
    const [hash, quote, tickSpacing, listed] = await Promise.all([
      client.readContract({ address: factory, abi: factoryAbi, functionName: 'basketInitCodeHash', args: [name, symbol, [...legs], [...units]] }),
      client.readContract({ address: hook, abi: hookAbi, functionName: 'QUOTE' }),
      client.readContract({ address: hook, abi: hookAbi, functionName: 'TICK_SPACING' }),
      listAssets(),
    ]);
    const nav = navPreview(legs.map((token, i) => ({ token, units: units[i] ?? 0n })), listed);
    if (nav === null) return { kind: 'rejected', error: { kind: 'invalid', detail: 'A leg has no price yet.' } };
    let found = findBasketSalt(factory, creator, hash, quote);
    // the same basket from the same creator lands on the same address, so skip salts already used
    while (await client.readContract({ address: factory, abi: factoryAbi, functionName: 'isBasket', args: [found.basket] })) found = findBasketSalt(factory, creator, hash, quote, found.salt + 1n);
    const key = { currency0: found.basket, currency1: quote, fee: DYNAMIC_FEE_FLAG, tickSpacing, hooks: hook };
    const sqrtPriceX96 = navSqrtPriceX96(nav, (await tokenOf(quote)).decimals);
    return planCreate({ factory, poolManager, oracle, key, name, symbol, legs, units, salt: found.salt, sqrtPriceX96 });
  }

  return {
    capability: () => (ZERO.test(factory) ? 'unavailable' : signerOf(wallet) === null ? 'preview' : 'live'),
    listAssets,
    simulated: () => [],
    createBasket: (legs, units, name, symbol, onState) => guarded(wallet, (creator) => plan(creator, legs, units, name, symbol), onState),
  };
}
