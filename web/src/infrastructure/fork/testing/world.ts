import { ACCOUNT } from './fakeWallet';
import type { Address } from '../../../domain/types';
import { WAD } from '../../../domain/wad';
import { factoryAbi, feedAbi, hookAbi, oracleAbi, permit2Abi, poolManagerAbi, positionsAbi, quoterAbi, seatAbi, stateViewAbi, tokenAbi, vaultAbi } from '../abi';
import { REVERT, createFakeChain, type Call, type World } from './fakeChain';

export const addr = (n: number): Address => `0x${n.toString(16).padStart(40, '0')}`;
export const [BASKET, ORACLE, HOOK, FACTORY, SPY, NVDA, SPY_FEED, NVDA_FEED, USDG, MANAGER, MARKET_FEED] = [0xb01, 0x0c1, 0x401, 0xfac, 0xa01, 0xa02, 0xf01, 0xf02, 0xd01, 0xca1, 0xf03].map(addr) as [Address, Address, Address, Address, Address, Address, Address, Address, Address, Address, Address];
export const SQRT_PRICE_X96 = 2n * 2n ** 96n;
// the hook's quote for basket creation: high enough that about half of all addresses sort below it
export const HIGH_QUOTE: Address = '0x8000000000000000000000000000000000000D01';
export const INIT_CODE_HASH = `0x${'cc'.repeat(32)}` as const;
export const TERM_END = 1_796_100_000;
export const FEES = [100, 100, 100, 100, 127, 173, 233, 310, 398, 608, 1004, 1500];
export const BLOCK = 4321n;
export const NOW = 1_796_000_100n;
export const LATEST_ROUND = 10n;
export const PHASE = 1n << 64n;
export const roundTime = (round: bigint): bigint => NOW - 900n - (LATEST_ROUND - round) * 3600n;
const PRICE = { [SPY_FEED]: 500n, [NVDA_FEED]: 150n, [MARKET_FEED]: 600n };
const ABIS = [hookAbi, oracleAbi, vaultAbi, tokenAbi, feedAbi, factoryAbi, seatAbi, poolManagerAbi, stateViewAbi, quoterAbi, permit2Abi, positionsAbi];

export type WorldOptions = { unregistered?: Address; notch?: number; approved?: boolean; positionOwner?: Address };

export function worldAnswer({ unregistered, notch = 7, approved = false, positionOwner = ACCOUNT }: WorldOptions = {}) {
  return ({ to: target, functionName, args }: Call): unknown => {
    const to = target.toLowerCase();
    switch (functionName) {
      case 'poolKeyOf':
        return { currency0: BASKET, currency1: USDG, fee: 0x800000, tickSpacing: 60, hooks: HOOK };
      case 'getSlot0':
        return [SQRT_PRICE_X96, 1000, 0, 0];
      case 'allowance':
        return args.length === 3 ? [approved ? 10n ** 12n : 0n, approved ? 2_000_000_000 : 0, 0] : approved ? 10n ** 12n : 0n;
      case 'getPoolAndPositionInfo':
        return [{ currency0: BASKET, currency1: USDG, fee: 0x800000, tickSpacing: 60, hooks: HOOK }, 0n];
      case 'ownerOf':
        return positionOwner;
      case 'getPositionLiquidity':
        return 1_000n;
      case 'getLiquidity':
        return 5_000n;
      case 'quoteExactInputSingle':
        return [(args[0] as { exactAmount: bigint }).exactAmount - 2n, 90_000n];
      case 'manager':
        return MANAGER;
      case 'auction':
        return { bidder: addr(0), end: 0, amount: 0n };
      case 'term':
        return { manager: MANAGER, end: TERM_END };
      case 'refunds':
        return 25n;
      case 'owed':
        return String(args[0]).toLowerCase() === SPY ? 3n : 0n;
      case 'minRent':
        return (BigInt(args[0] as number) + 1n) * 10_000_000n;
      case 'lvrRent':
        return 55_000_000n;
      case 'AUCTION_DURATION':
        return 900;
      case 'TERM_DURATION':
        return 86_400;
      case 'balanceOf':
        return args.length === 1 ? 5n : BigInt(args[1] as bigint) === BigInt(BASKET) ? 7n : 9n;
      case 'isOperator':
        return true;
      case 'basketCount':
        return 1n;
      case 'basketAt':
        return BASKET;
      case 'isBasket':
        return false;
      case 'basketInitCodeHash':
        return INIT_CODE_HASH;
      case 'assets':
        return [SPY, NVDA];
      case 'QUOTE':
        return HIGH_QUOTE;
      case 'TICK_SPACING':
        return 60;
      case 'legs':
        return [[SPY, NVDA], [WAD, 2n * WAD]];
      case 'symbol':
        return to === SPY ? 'SPY' : to === NVDA ? 'NVDA' : to === BASKET ? 'TECH' : to === USDG ? 'USDG' : REVERT;
      case 'feedOf':
        return String(args[0]).toLowerCase() === unregistered ? addr(0) : String(args[0]).toLowerCase() === SPY ? SPY_FEED : NVDA_FEED;
      case 'moments':
        return [10n, -5n, 7n];
      case 'paused':
        return false;
      case 'oraclePaused':
        return to === NVDA ? REVERT : true;
      case 'assetState':
        return { lastRound: 9n, samples: 40, lastPrice: 500n * WAD, variance: 1n, covariance: 1n };
      case 'decimals':
        return 8;
      case 'latestRoundData':
        return [PHASE | LATEST_ROUND, (PRICE[to as keyof typeof PRICE] ?? 0n) * 10n ** 8n, 0n, roundTime(LATEST_ROUND), PHASE | LATEST_ROUND];
      case 'getRoundData': {
        const id = args[0] as bigint;
        return [id, (PRICE[to as keyof typeof PRICE] ?? 0n) * 10n ** 8n, 0n, roundTime(id & (PHASE - 1n)), id];
      }
      case 'riskOf':
        return [notch, false];
      case 'basketSigma':
        return REVERT;
      case 'marketVariance':
        return 3n;
      case 'marketState':
        return { lastRound: 0n, samples: 31, lastPrice: 0n, variance: 0n, covariance: 0n };
      case 'lastDay':
        return 20_400;
      case 'feeByNotch':
        return FEES[Number(args[0])];
      default:
        throw new Error(`unexpected ${functionName}`);
    }
  };
}

export const worldOf = (options: WorldOptions = {}): World => ({ abis: ABIS, block: () => ({ number: BLOCK, timestamp: NOW }), answer: worldAnswer(options) });
export const createWorldChain = (options: WorldOptions = {}) => createFakeChain(worldOf(options));
