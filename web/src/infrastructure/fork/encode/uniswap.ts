import { encodeAbiParameters, encodeFunctionData, encodePacked, parseAbi } from 'viem';
import type { Address, Hex } from '../../../domain/types';
import type { TxRequest } from '../../../application/ports/wallet';
import type { PoolKey } from '../poolKey';

const ACTION = { decrease: 0x01, mint: 0x02, burn: 0x03, swapExactInSingle: 0x06, settleAll: 0x0c, settlePair: 0x0d, takeAll: 0x0f, takePair: 0x11 } as const;
const V4_SWAP = '0x10';

const poolKeyType = {
  type: 'tuple',
  components: [
    { name: 'currency0', type: 'address' },
    { name: 'currency1', type: 'address' },
    { name: 'fee', type: 'uint24' },
    { name: 'tickSpacing', type: 'int24' },
    { name: 'hooks', type: 'address' },
  ],
} as const;

const erc20Abi = parseAbi(['function approve(address spender, uint256 amount) returns (bool)']);
const permit2Abi = parseAbi(['function approve(address token, address spender, uint160 amount, uint48 expiration)']);
const routerAbi = parseAbi(['function execute(bytes commands, bytes[] inputs, uint256 deadline)']);
const positionsAbi = parseAbi(['function modifyLiquidities(bytes unlockData, uint256 deadline)']);

const plan = (actions: readonly number[], params: readonly Hex[]): Hex =>
  encodeAbiParameters([{ type: 'bytes' }, { type: 'bytes[]' }], [encodePacked(actions.map(() => 'uint8' as const), [...actions]), [...params]]);
const currencies = (key: PoolKey): Hex => encodeAbiParameters([{ type: 'address' }, { type: 'address' }], [key.currency0, key.currency1]);
const takePair = (key: PoolKey, recipient: Address): Hex =>
  encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'address' }], [key.currency0, key.currency1, recipient]);
const amountOf = (currency: Address, amount: bigint): Hex => encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [currency, amount]);

export const erc20Approve = (token: Address, spender: Address, amount: bigint): TxRequest => ({
  to: token,
  data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [spender, amount] }),
});

export const permit2Approve = (permit2: Address, token: Address, spender: Address, amount: bigint, expiration: number): TxRequest => ({
  to: permit2,
  data: encodeFunctionData({ abi: permit2Abi, functionName: 'approve', args: [token, spender, amount, expiration] }),
});

export type SwapInput = { router: Address; key: PoolKey; zeroForOne: boolean; amountIn: bigint; minOut: bigint; deadline: bigint };

export function encodeSwapExactIn({ router, key, zeroForOne, amountIn, minOut, deadline }: SwapInput): TxRequest {
  const [currencyIn, currencyOut] = zeroForOne ? [key.currency0, key.currency1] : [key.currency1, key.currency0];
  const swapType = {
    type: 'tuple',
    components: [
      { name: 'poolKey', ...poolKeyType },
      { name: 'zeroForOne', type: 'bool' },
      { name: 'amountIn', type: 'uint128' },
      { name: 'amountOutMinimum', type: 'uint128' },
      { name: 'minHopPriceX36', type: 'uint256' },
      { name: 'hookData', type: 'bytes' },
    ],
  } as const;
  const swap = encodeAbiParameters([swapType], [{ poolKey: key, zeroForOne, amountIn, amountOutMinimum: minOut, minHopPriceX36: 0n, hookData: '0x' }]);
  const input = plan([ACTION.swapExactInSingle, ACTION.settleAll, ACTION.takeAll], [swap, amountOf(currencyIn, amountIn), amountOf(currencyOut, minOut)]);
  return { to: router, data: encodeFunctionData({ abi: routerAbi, functionName: 'execute', args: [V4_SWAP, [input], deadline] }) };
}

const modify = (positionManager: Address, unlockData: Hex, deadline: bigint): TxRequest => ({
  to: positionManager,
  data: encodeFunctionData({ abi: positionsAbi, functionName: 'modifyLiquidities', args: [unlockData, deadline] }),
});

export type MintInput = { positionManager: Address; key: PoolKey; tickLower: number; tickUpper: number; liquidity: bigint; amount0Max: bigint; amount1Max: bigint; owner: Address; deadline: bigint };

export function encodeMintPosition({ positionManager, key, tickLower, tickUpper, liquidity, amount0Max, amount1Max, owner, deadline }: MintInput): TxRequest {
  const params = encodeAbiParameters(
    [poolKeyType, { type: 'int24' }, { type: 'int24' }, { type: 'uint256' }, { type: 'uint128' }, { type: 'uint128' }, { type: 'address' }, { type: 'bytes' }],
    [key, tickLower, tickUpper, liquidity, amount0Max, amount1Max, owner, '0x'],
  );
  return modify(positionManager, plan([ACTION.mint, ACTION.settlePair], [params, currencies(key)]), deadline);
}

export type DecreaseInput = { positionManager: Address; key: PoolKey; tokenId: bigint; liquidity: bigint; amount0Min: bigint; amount1Min: bigint; recipient: Address; deadline: bigint };

// liquidity 0 collects fees and rent without removing the position
export function encodeDecreaseLiquidity({ positionManager, key, tokenId, liquidity, amount0Min, amount1Min, recipient, deadline }: DecreaseInput): TxRequest {
  const params = encodeAbiParameters(
    [{ type: 'uint256' }, { type: 'uint256' }, { type: 'uint128' }, { type: 'uint128' }, { type: 'bytes' }],
    [tokenId, liquidity, amount0Min, amount1Min, '0x'],
  );
  return modify(positionManager, plan([ACTION.decrease, ACTION.takePair], [params, takePair(key, recipient)]), deadline);
}

export type BurnInput = Omit<DecreaseInput, 'liquidity'>;

export function encodeBurnPosition({ positionManager, key, tokenId, amount0Min, amount1Min, recipient, deadline }: BurnInput): TxRequest {
  const params = encodeAbiParameters([{ type: 'uint256' }, { type: 'uint128' }, { type: 'uint128' }, { type: 'bytes' }], [tokenId, amount0Min, amount1Min, '0x']);
  return modify(positionManager, plan([ACTION.burn, ACTION.takePair], [params, takePair(key, recipient)]), deadline);
}

const poolManagerAbi = parseAbi(['struct PoolKey { address currency0; address currency1; uint24 fee; int24 tickSpacing; address hooks; }', 'function initialize(PoolKey key, uint160 sqrtPriceX96) returns (int24 tick)']);

export const encodeInitialize = (poolManager: Address, key: PoolKey, sqrtPriceX96: bigint): TxRequest => ({
  to: poolManager,
  data: encodeFunctionData({ abi: poolManagerAbi, functionName: 'initialize', args: [key, sqrtPriceX96] }),
});
