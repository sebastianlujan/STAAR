import { describe, expect, it } from 'vitest';
import { changeText, navText } from './display';
import { WAD, toWad } from './wad';

describe('display text', () => {
  it('prints a NAV with thousands and two decimals', () => {
    expect(navText(toWad(1234.5))).toBe('1,234.50');
  });

  it('signs a change and names its direction', () => {
    expect(changeText(WAD / 50n)).toEqual({ text: '+2.00%', direction: 'up' });
    expect(changeText(-WAD / 40n)).toEqual({ text: '-2.50%', direction: 'down' });
    expect(changeText(0n)).toEqual({ text: '0.00%', direction: 'flat' });
  });
});
