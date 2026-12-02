import { navOf } from '../../domain/nav';
import { SCENARIO_START } from '../../domain/scenario';
import type { Address, BasketRef, Hex, Seconds, TokenRef, Wad } from '../../domain/types';
import { WAD } from '../../domain/wad';
import type { EngineSnapshot } from './engine';
import { BASKET_LEGS, type DemoLeg } from './market';

// Wednesday 14:00 UTC, inside US market hours so the demo is moving whenever it is opened
export const DEMO_START: Seconds = SCENARIO_START + 2 * 3600;

export const BASKET: Address = '0x0000000000000000000000000000000000000b01';
export const POOL_ID: Hex = `0x${'b01'.padStart(64, '0')}`;
export const DEMO_MANAGER: Address = '0x0000000000000000000000000000000000000c01';
export const USDG: TokenRef = { address: '0x0000000000000000000000000000000000000d01', symbol: 'USDG', decimals: 6 };
export const TECH: TokenRef = { address: BASKET, symbol: 'TECH', decimals: 18 };

export const legToken = (leg: DemoLeg): TokenRef => ({
  address: `0x${(0xa00 + BASKET_LEGS.indexOf(leg) + 1).toString(16).padStart(40, '0')}`,
  symbol: leg.symbol,
  decimals: 18,
});

export const BASKET_REF: BasketRef = {
  address: BASKET,
  symbol: TECH.symbol,
  legs: BASKET_LEGS.map((leg) => ({ token: legToken(leg), units: WAD })),
};

export const toWad = (value: number): Wad => BigInt(Math.round(value * 1e9)) * 10n ** 9n;

export const priceWadOf = (snapshot: EngineSnapshot, leg: DemoLeg): Wad => toWad(snapshot.prices[leg.symbol] ?? leg.anchor);

export const navOfSnapshot = (snapshot: EngineSnapshot): Wad =>
  navOf(BASKET_LEGS.map((leg) => ({ units: WAD, priceWad: priceWadOf(snapshot, leg) })));
