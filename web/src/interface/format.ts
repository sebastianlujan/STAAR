import { feePercent } from '../domain/fee';
import type { Pips, Wad } from '../domain/types';
import { wadToNumber } from '../domain/wad';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatUsd = (wad: Wad | null): string => (wad === null ? 'n/a' : usd.format(wadToNumber(wad)));
export const formatFee = (pips: Pips): string => `${feePercent(pips)}%`;
