import { navOf } from '../../domain/nav';
import { SCENARIO_START, type ScenarioState } from '../../domain/scenario';
import type { Address, BasketRef, Hex, Seconds, TokenRef, Wad } from '../../domain/types';
import { WAD, toWad } from '../../domain/wad';
import type { EngineSnapshot } from './engine';
import { ALL_LEGS, DEMO_BASKETS, type DemoBasket, type DemoLeg } from './market';

// Wednesday 14:00 UTC, inside US market hours so the demo is moving whenever it is opened
export const DEMO_START: Seconds = SCENARIO_START + 2 * 3600;

export const DEMO_MANAGER: Address = '0x0000000000000000000000000000000000000c01';
export const USDG: TokenRef = { address: '0x0000000000000000000000000000000000000d01', symbol: 'USDG', decimals: 6 };

export type DemoRef = DemoBasket & { address: Address; token: TokenRef; poolId: Hex };

const hex = (n: number, digits: number) => n.toString(16).padStart(digits, '0');

export const DEMO_REFS: readonly DemoRef[] = DEMO_BASKETS.map((basket, i) => {
  const address: Address = `0x${hex(0xb01 + i, 40)}`;
  return { ...basket, address, token: { address, symbol: basket.symbol, decimals: 18 }, poolId: `0x${hex(0xb01 + i, 64)}` };
});
// the lead basket, which the scenario simulator drives
export const BASKET: Address = (DEMO_REFS[0] as DemoRef).address;

export function demoBasketOf(address: Address): DemoRef {
  const found = DEMO_REFS.find((ref) => ref.address === address.toLowerCase());
  if (found === undefined) throw new Error(`unknown demo basket ${address}`);
  return found;
}

export const legToken = (leg: DemoLeg): TokenRef => ({
  address: `0x${hex(0xa00 + ALL_LEGS.findIndex((l) => l.symbol === leg.symbol), 40)}`,
  symbol: leg.symbol,
  decimals: 18,
});

export const refOf = (ref: DemoRef): BasketRef => ({
  address: ref.address,
  symbol: ref.symbol,
  legs: ref.legs.map((leg) => ({ token: legToken(leg), units: WAD })),
});

export const scenarioOf = (snapshot: EngineSnapshot, ref: DemoRef): ScenarioState => snapshot.scenarios[ref.symbol] ?? snapshot.scenario;

export const priceWadOf = (snapshot: EngineSnapshot, leg: DemoLeg): Wad => toWad(snapshot.prices[leg.symbol] ?? leg.anchor);

export const navOfSnapshot = (snapshot: EngineSnapshot, ref: DemoRef): Wad =>
  navOf(ref.legs.map((leg) => ({ units: WAD, priceWad: priceWadOf(snapshot, leg) })));
