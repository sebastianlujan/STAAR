import { encodeAbiParameters } from 'viem';
import { describe, expect, it } from 'vitest';
import type { Hex } from '../../domain/types';
import { reasonOfData, reasonOfError, selectorOfError } from './revert';

const FROZEN: Hex = '0xaaa1ec40';
const BID_TOO_LOW: Hex = '0x19048890';
const ZERO = `0x${'00'.repeat(20)}` as Hex;

const wrapped = (reason: Hex): Hex =>
  `0x90bfb865${encodeAbiParameters([{ type: 'address' }, { type: 'bytes4' }, { type: 'bytes' }, { type: 'bytes' }], [ZERO, '0x12345678', reason, '0xa9e35b2f']).slice(2)}`;
const executionFailed = (message: Hex): Hex => `0x2c4029e9${encodeAbiParameters([{ type: 'uint256' }, { type: 'bytes' }], [0n, message]).slice(2)}`;

describe('reasonOfData', () => {
  it('maps a plain custom error', () => {
    expect(reasonOfData(BID_TOO_LOW)).toBe('Bid at least the floor shown.');
  });

  it('unwraps a hook failure inside an execution failure', () => {
    expect(reasonOfData(executionFailed(wrapped(FROZEN)))).toBe('Swaps are paused while the grade is frozen.');
  });

  it('maps the oracle and factory errors the issue calls out', () => {
    expect(reasonOfData('0xfc2cf2a9')).toContain('price feed is stale');
    expect(reasonOfData('0x9956f877')).toContain('locked oracle');
  });

  it('names the seat accrual errors', () => {
    expect(reasonOfData('0x15b8ba90')).toContain('only the pool hook');
    expect(reasonOfData('0xf625a4d7')).toContain('rent payout fell short');
  });

  it('names empty and unknown reverts', () => {
    expect(reasonOfData('0x')).toContain('encoded wrong');
    expect(reasonOfData('0xdeadbeef')).toBe('Reverted (0xdeadbeef).');
    expect(reasonOfData('0x2c4029e9')).toBe('Reverted (0x2c4029e9).');
  });
});

describe('selectorOfError', () => {
  it('peels the quoter wrapper down to the custom error, and is null without revert data', () => {
    const inner = { data: `0x6190b2b0${encodeAbiParameters([{ type: 'bytes' }], [`0x7a5ed734${'11'.repeat(32)}`]).slice(2)}` as Hex, walk: undefined };
    const outer = { walk: (check: (e: unknown) => boolean) => (check(inner) ? inner : null) };
    expect(selectorOfError(outer)).toBe('0x7a5ed734');
    expect(selectorOfError(new Error('boom'))).toBeNull();
  });
});

describe('reasonOfError', () => {
  it('reads revert data off the cause chain', () => {
    const inner = { data: BID_TOO_LOW, walk: undefined };
    const outer = { walk: (check: (e: unknown) => boolean) => (check(inner) ? inner : null) };
    expect(reasonOfError(outer)).toBe('Bid at least the floor shown.');
  });

  it('explains a wallet rejection and falls back to the first message line', () => {
    expect(reasonOfError(Object.assign(new Error('x'), { code: 4001 }))).toContain('rejected');
    expect(reasonOfError(new Error('boom\nmore'))).toBe('boom');
  });
});
