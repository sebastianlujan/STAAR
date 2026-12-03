import * as z from 'zod/mini';
import type { Address, Hex } from '../domain/types';

const address = z.custom<Address>((v) => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v));
const poolId = z.custom<Hex>((v) => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v));

const ForkConfig = z.object({
  chainId: z.int().check(z.positive()),
  chainName: z.string(),
  rpc: z.string(),
  faucet: address,
  tokens: z.object({ USDG: address, legs: z.array(z.object({ symbol: z.string(), address })) }),
  periphery: z.object({
    poolManager: address,
    positionManager: address,
    universalRouter: address,
    permit2: address,
    v4Quoter: address,
    stateView: address,
  }),
  oracle: address,
  // the oracle keeps its market factor feed (SPY) internal, so the deploy names it here for the chart's benchmark
  marketFeed: z.optional(address),
  factory: address,
  baskets: z.array(z.object({ symbol: z.optional(z.string()), name: z.string(), vault: address, hook: address, seat: address, poolId })),
});

export type ForkConfig = z.infer<typeof ForkConfig>;
export type ParsedConfig = { ok: true; config: ForkConfig } | { ok: false; error: string };

const ZERO_ADDRESS = /^0x0{40}$/;
const ZERO_POOL_ID = /^0x0{64}$/;
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export function parseConfig(raw: unknown): ParsedConfig {
  const result = ForkConfig.safeParse(raw);
  return result.success ? { ok: true, config: result.data } : { ok: false, error: z.prettifyError(result.error) };
}

const same = (a: string, b: string | undefined): boolean => a.toLowerCase() === b?.toLowerCase();

// the hook and the seat auction are singletons keyed by basket, so every basket must name the same two
export const isComplete = (config: ForkConfig): boolean =>
  !ZERO_ADDRESS.test(config.oracle) &&
  config.baskets.length > 0 &&
  config.baskets.every(
    (b) => !ZERO_ADDRESS.test(b.hook) && !ZERO_POOL_ID.test(b.poolId) && same(b.hook, config.baskets[0]?.hook) && same(b.seat, config.baskets[0]?.seat),
  );

export function isAllowedRpcUrl(rpc: string, origin: string): boolean {
  try {
    const url = new URL(rpc, origin);
    const secure = url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.includes(url.hostname));
    return url.origin === new URL(origin).origin && secure;
  } catch {
    return false;
  }
}

export const chainMismatch = (chainIdHex: string, expected: number): boolean => Number(chainIdHex) !== expected;
