import { describe, expect, it } from 'vitest';
import { txStatusOf } from './txView';

const hash = `0x${'ab'.repeat(32)}` as const;

describe('txStatusOf', () => {
  it('hides when idle and names every stage otherwise', () => {
    expect(txStatusOf({ kind: 'idle' })).toBeNull();
    expect(txStatusOf({ kind: 'signing' })?.text).toBe('Confirm in your wallet');
    expect(txStatusOf({ kind: 'pending', hash })?.icon).toBe('clock');
    expect(txStatusOf({ kind: 'confirmed', hash })).toMatchObject({ icon: 'check', tone: 'good' });
  });

  it('passes the decoded revert reason through', () => {
    expect(txStatusOf({ kind: 'reverted', reason: 'Swaps are paused while the grade is frozen.' })).toEqual({
      icon: 'warning',
      text: 'Swaps are paused while the grade is frozen.',
      tone: 'bad',
    });
  });
});
