import type { Wad } from './types';

export const WAD: Wad = 10n ** 18n;

export const mulWad = (a: bigint, b: bigint): bigint => (a * b) / WAD;
export const divWad = (a: bigint, b: bigint): bigint => (a * WAD) / b;
export const mulDivUp = (a: bigint, b: bigint, d: bigint): bigint => (a * b + d - 1n) / d;

export const toWad = (value: number): Wad => BigInt(Math.round(value * 1e9)) * 10n ** 9n;

export const wadToNumber = (value: Wad): number => Number(value / 10n ** 12n) / 1e6;
