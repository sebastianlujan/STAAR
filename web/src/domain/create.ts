import { navOf } from './nav';
import type { Address, TokenRef, Wad } from './types';

export type ListedAsset = { token: TokenRef; priceWad: Wad | null };
export type DraftLeg = { token: Address; units: Wad };
export type BasketDraft = { name: string; symbol: string; legs: readonly DraftLeg[] };
export type DraftIssue = 'no-legs' | 'zero-units' | 'duplicate-leg' | 'unlisted-leg' | 'no-name' | 'no-symbol' | 'too-long';

export const CREATE_STEPS = ['Create', 'Initialize pool at reference value', 'Poke to refresh grade'] as const;
// the vault packs its name and symbol into one word each with LibString.toSmallString
export const MAX_TEXT_BYTES = 32;

const key = (address: Address) => address.toLowerCase();
const bytes = (text: string) => new TextEncoder().encode(text).length;

// the vault's constructor and the factory's registry check, plus a name and symbol the shelf can show
export function draftIssues({ name, symbol, legs }: BasketDraft, listed: readonly ListedAsset[]): DraftIssue[] {
  const known = new Set(listed.map((asset) => key(asset.token.address)));
  const issues: DraftIssue[] = [];
  if (legs.length === 0) issues.push('no-legs');
  if (legs.some((leg) => leg.units <= 0n)) issues.push('zero-units');
  if (new Set(legs.map((leg) => key(leg.token))).size !== legs.length) issues.push('duplicate-leg');
  if (legs.some((leg) => !known.has(key(leg.token)))) issues.push('unlisted-leg');
  if (name.trim() === '') issues.push('no-name');
  if (symbol.trim() === '') issues.push('no-symbol');
  if (bytes(name.trim()) > MAX_TEXT_BYTES || bytes(symbol.trim()) > MAX_TEXT_BYTES) issues.push('too-long');
  return issues;
}

// NAV of one share at the listed prices, null until every leg has a price
export function navPreview(legs: readonly DraftLeg[], listed: readonly ListedAsset[]): Wad | null {
  const priced = legs.map((leg) => ({ units: leg.units, priceWad: listed.find((a) => key(a.token.address) === key(leg.token))?.priceWad ?? null }));
  if (priced.length === 0 || priced.some((leg) => leg.priceWad === null)) return null;
  return navOf(priced.map((leg) => ({ units: leg.units, priceWad: leg.priceWad ?? 0n })));
}

const isqrt = (n: bigint): bigint => {
  if (n < 2n) return n;
  let [x, y] = [n, (n + 1n) / 2n];
  while (y < x) [x, y] = [y, (y + n / y) / 2n];
  return x;
};

// mirrors NavLib.sqrtPriceX96(nav, 18, 18, quoteDecimals): an 18-decimal basket as currency0 priced in the quote
export const navSqrtPriceX96 = (navWad: Wad, quoteDecimals: number): bigint => isqrt((navWad * 10n ** BigInt(quoteDecimals) * (1n << 192n)) / 10n ** 36n);
