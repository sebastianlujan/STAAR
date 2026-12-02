import type { LegRef, TokenRef, Wad } from './types';
import { mulDivUp, mulWad, WAD } from './wad';

export type LegAmount = { token: TokenRef; amount: bigint };

// mint pulls each leg rounded up, redeem pays it rounded down
export const legAmounts = (legs: readonly LegRef[], shares: Wad, mode: 'mint' | 'redeem'): LegAmount[] =>
  legs.map(({ token, units }) => ({ token, amount: mode === 'mint' ? mulDivUp(shares, units, WAD) : mulWad(shares, units) }));
