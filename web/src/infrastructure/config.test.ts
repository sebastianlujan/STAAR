import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Address } from '../domain/types';
import { chainMismatch, isAllowedRpcUrl, isComplete, parseConfig, type ForkConfig } from './config';

const example: unknown = JSON.parse(readFileSync(new URL('../../../ops/fork/config.example.json', import.meta.url), 'utf8'));
const A = (n: number): Address => `0x${n.toString(16).padStart(40, '0')}`;
const withBasket = (patch: Record<string, unknown>) => {
  const raw = structuredClone(example) as { baskets: Record<string, unknown>[] };
  for (const basket of raw.baskets) Object.assign(basket, patch);
  return raw;
};
const parsed = (raw: unknown): ForkConfig => {
  const result = parseConfig(raw);
  if (!result.ok) throw new Error(result.error);
  return result.config;
};
const deployed = (): ForkConfig => ({
  ...parsed(withBasket({ vault: A(1), hook: A(2), seat: A(3), poolId: `0x${'1'.repeat(64)}` })),
  oracle: A(4),
});

describe('parseConfig', () => {
  it('accepts the example config', () => {
    expect(parseConfig(example)).toMatchObject({ ok: true, config: { chainId: 466399, rpc: '/rpc' } });
  });

  it('keeps the market feed, and does without one', () => {
    expect(parseConfig({ ...(example as object), marketFeed: '0x319724394D3A0e3669269846abE664Cd621f9f6A' })).toMatchObject({ ok: true, config: { marketFeed: '0x319724394D3A0e3669269846abE664Cd621f9f6A' } });
    const { marketFeed: _feed, ...rest } = example as Record<string, unknown>;
    expect(parseConfig(rest).ok).toBe(true);
  });

  it('reports a missing field', () => {
    const { oracle: _oracle, ...rest } = example as Record<string, unknown>;
    const result = parseConfig(rest);
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.error).toContain('oracle');
  });

  it('rejects a malformed address, a malformed pool id and a bad chain id', () => {
    expect(parseConfig(withBasket({ hook: '0x1234' })).ok).toBe(false);
    expect(parseConfig(withBasket({ poolId: '0x1234' })).ok).toBe(false);
    expect(parseConfig({ ...(example as object), chainId: -1 }).ok).toBe(false);
    expect(parseConfig(null).ok).toBe(false);
  });
});

describe('isComplete', () => {
  it('is false for the example, whose addresses are zero', () => {
    expect(isComplete(parsed(example))).toBe(false);
  });

  it('is true once the oracle, hook and pool id are set', () => {
    expect(isComplete(deployed())).toBe(true);
  });

  it('is false for a zero pool id, a zero hook, a zero oracle or no baskets', () => {
    const config = deployed();
    const [basket] = config.baskets;
    if (!basket) throw new Error('missing basket');
    expect(isComplete({ ...config, baskets: [{ ...basket, poolId: `0x${'0'.repeat(64)}` }] })).toBe(false);
    expect(isComplete({ ...config, baskets: [{ ...basket, hook: A(0) }] })).toBe(false);
    expect(isComplete({ ...config, oracle: A(0) })).toBe(false);
    expect(isComplete({ ...config, baskets: [] })).toBe(false);
  });

  it('needs every basket to share the singleton hook and seat', () => {
    const config = deployed();
    const [basket] = config.baskets;
    if (!basket) throw new Error('missing basket');
    const second = { ...basket, vault: A(9) };
    expect(isComplete({ ...config, baskets: [basket, second] })).toBe(true);
    expect(isComplete({ ...config, baskets: [basket, { ...second, hook: A(8) }] })).toBe(false);
    expect(isComplete({ ...config, baskets: [basket, { ...second, seat: A(8) }] })).toBe(false);
  });
});

describe('isAllowedRpcUrl', () => {
  const origin = 'https://starr.example';

  it('accepts a same-origin path and a same-origin absolute url', () => {
    expect(isAllowedRpcUrl('/rpc', origin)).toBe(true);
    expect(isAllowedRpcUrl('https://starr.example/rpc', origin)).toBe(true);
  });

  it('rejects a foreign origin, another port and a downgraded scheme', () => {
    expect(isAllowedRpcUrl('https://evil.example/rpc', origin)).toBe(false);
    expect(isAllowedRpcUrl('https://starr.example:8443/rpc', origin)).toBe(false);
    expect(isAllowedRpcUrl('http://starr.example/rpc', origin)).toBe(false);
  });

  it('allows plain http only on loopback', () => {
    expect(isAllowedRpcUrl('/rpc', 'http://127.0.0.1:3000')).toBe(true);
    expect(isAllowedRpcUrl('/rpc', 'http://localhost:3000')).toBe(true);
  });

  it('rejects an unparseable origin', () => {
    expect(isAllowedRpcUrl('/rpc', 'not a url')).toBe(false);
  });
});

describe('chainMismatch', () => {
  it('compares the eth_chainId result with the configured id', () => {
    expect(chainMismatch('0x71ddf', 466399)).toBe(false);
    expect(chainMismatch('0x1237', 466399)).toBe(true);
    expect(chainMismatch('', 466399)).toBe(true);
  });
});
