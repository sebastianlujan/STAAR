import type { Wad } from './types';

export const WAD: Wad = 10n ** 18n;

export const mulWad = (a: bigint, b: bigint): bigint => (a * b) / WAD;
export const divWad = (a: bigint, b: bigint): bigint => (a * WAD) / b;
export const mulDivUp = (a: bigint, b: bigint, d: bigint): bigint => (a * b + d - 1n) / d;
