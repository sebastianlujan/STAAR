import { feePercent } from '../domain/fee';
import type { Pips, Wad } from '../domain/types';
import { wadToNumber } from '../domain/wad';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatUsd = (wad: Wad | null): string => (wad === null ? 'n/a' : usd.format(wadToNumber(wad)));
export const formatFee = (pips: Pips): string => `${feePercent(pips)}%`;

export const formatChange = (change: Wad | null): string => {
  if (change === null) return 'n/a';
  const percent = wadToNumber(change) * 100;
  return `${percent > 0 ? '+' : ''}${percent.toFixed(2)}%`;
};

export const directionOf = (change: Wad | null): 'up' | 'down' | 'flat' => (change === null || change === 0n ? 'flat' : change > 0n ? 'up' : 'down');

export function formatRemaining(seconds: number): string {
  const days = Math.round(seconds / 86_400);
  if (days >= 1) return `${days} ${days === 1 ? 'day' : 'days'}`;
  const hours = Math.ceil(seconds / 3_600);
  return `${Math.max(hours, 1)} h`;
}

export function formatClock(seconds: number): string {
  const left = Math.max(0, Math.floor(seconds));
  const [h, m, s] = [Math.floor(left / 3_600), Math.floor((left % 3_600) / 60), left % 60];
  return [h, m, s].map((part) => String(part).padStart(2, '0')).join(':');
}
