import { wadToNumber } from './wad';
import type { Wad } from './types';

export const navText = (nav: Wad): string => wadToNumber(nav).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function changeText(change: Wad): { text: string; direction: 'up' | 'down' | 'flat' } {
  const percent = wadToNumber(change * 100n);
  const text = `${percent > 0 ? '+' : ''}${percent.toFixed(2)}%`;
  return { text, direction: percent > 0 ? 'up' : percent < 0 ? 'down' : 'flat' };
}

export const daysText = (seconds: number): string => {
  const days = Math.round(seconds / 86_400);
  return `${days} ${days === 1 ? 'day' : 'days'}`;
};
