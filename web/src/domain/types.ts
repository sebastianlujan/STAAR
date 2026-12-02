export type Address = `0x${string}`;
export type Hex = `0x${string}`;
export type Seconds = number;
export type Pips = number;
export type Wad = bigint;

export type Notch = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
export type Letter = 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'C-' | 'D+' | 'D' | 'D-';
export type FeeSchedule = readonly Pips[];

export type TokenRef = { address: Address; symbol: string; decimals: number };
export type LegRef = { token: TokenRef; units: Wad };
export type BasketRef = { address: Address; symbol: string; legs: readonly LegRef[] };
