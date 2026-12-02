import { describe, expect, it } from 'vitest';
import { formatAmount, parseAmount } from './amount';

describe('amount', () => {
  it('parses decimals to base units and rejects bad input', () => {
    expect(parseAmount('1000', 6)).toBe(1_000_000_000n);
    expect(parseAmount('0.5', 6)).toBe(500_000n);
    expect(parseAmount('1.', 6)).toBe(1_000_000n);
    expect(parseAmount('1.1234567', 6)).toBeNull();
    expect(parseAmount('', 6)).toBeNull();
    expect(parseAmount('-1', 6)).toBeNull();
    expect(parseAmount('1e3', 6)).toBeNull();
  });

  it('formats base units with grouping and trimmed zeros', () => {
    expect(formatAmount(1_234_567_800n, 6)).toBe('1,234.5678');
    expect(formatAmount(1_000_000n, 6)).toBe('1');
    expect(formatAmount(5n, 6)).toBe('0');
  });

});
