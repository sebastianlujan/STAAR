import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { BASKET, DEMO_START } from '../infrastructure/demo/basket';
import { WAD } from '../domain/wad';
import { compose, detectSource, seedOf, type ComposeEnv } from './composition';

const ORIGIN = 'https://starr.test';
const example = JSON.parse(readFileSync(new URL('../../../ops/fork/config.example.json', import.meta.url), 'utf8')) as {
  chainId: number;
  baskets: Record<string, string>[];
};
const NONZERO = '0x00000000000000000000000000000000000000a1';
const complete = {
  ...example,
  oracle: NONZERO,
  baskets: example.baskets.map((b) => ({ ...b, hook: NONZERO, poolId: `0x${'1'.repeat(64)}` })),
};

type Handler = (init: RequestInit | undefined) => Response | Promise<Response>;
const envOf = (routes: Record<string, Handler>, seed = 42): ComposeEnv & { calls: string[] } => {
  const calls: string[] = [];
  const fetcher = vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    calls.push(`${init?.method ?? 'GET'} ${url.href}`);
    const handler = routes[url.pathname];
    if (!handler) throw new TypeError('network down');
    return handler(init);
  }) as unknown as typeof fetch;
  return { origin: ORIGIN, fetch: fetcher, seed, calls };
};
const json = (body: unknown, status = 200): Handler => () => Response.json(body, { status });
const chain = (id: string): Handler => () => Response.json({ jsonrpc: '2.0', id: 1, result: id });
const reason = async (routes: Record<string, Handler>) => detectSource(envOf(routes));

describe('detectSource', () => {
  it('falls back to demo when the config is unreachable or not published', async () => {
    expect(await reason({})).toEqual({ kind: 'demo', reason: 'config-unavailable' });
    expect(await reason({ '/config.json': json({ error: 'config not published' }, 503) })).toEqual({ kind: 'demo', reason: 'config-unavailable' });
  });

  it('rejects a config that does not parse and treats the zero-address example as incomplete', async () => {
    expect(await reason({ '/config.json': json({ chainId: 'x' }) })).toEqual({ kind: 'demo', reason: 'config-invalid' });
    expect(await reason({ '/config.json': json(example) })).toEqual({ kind: 'demo', reason: 'config-incomplete' });
  });

  it('refuses a foreign rpc without calling it', async () => {
    const env = envOf({ '/config.json': json({ ...complete, rpc: 'https://evil.example/rpc' }) });
    expect(await detectSource(env)).toMatchObject({ kind: 'unavailable', reason: 'rpc-not-allowed' });
    expect(env.calls).toEqual([`GET ${ORIGIN}/config.json`]);
  });

  it('retains a configured fork offline and blocks a different chain instead of replacing it with examples', async () => {
    expect(await reason({ '/config.json': json(complete) })).toMatchObject({ kind: 'fork', health: 'offline', config: { chainId: complete.chainId } });
    expect(await reason({ '/config.json': json(complete), '/rpc': chain('0x1') })).toMatchObject({ kind: 'unavailable', reason: 'chain-mismatch' });
  });

  it('chooses the fork only when the same-origin rpc reports the configured chain', async () => {
    const env = envOf({ '/config.json': json(complete), '/rpc': chain(`0x${complete.chainId.toString(16)}`) });
    expect(await detectSource(env)).toMatchObject({ kind: 'fork' });
    expect(env.calls).toEqual([`GET ${ORIGIN}/config.json`, `POST ${ORIGIN}/rpc`]);
  });
});

describe('compose', () => {
  it('builds every port in demo with the seed, an open market and the NAV 900 case', async () => {
    const services = await compose(envOf({}, 7));
    expect(services.source).toEqual({ kind: 'demo', reason: 'config-unavailable', seed: 7 });
    expect(Object.keys(services.ports).sort()).toEqual(['factory', 'marketData', 'pool', 'risk', 'seat', 'shortMarket', 'trade']);
    expect(services.wallet.state()).toEqual({ kind: 'unavailable' });
    expect(services.scenario).not.toBeNull();
    const nav = await services.ports.marketData.readNav(BASKET);
    expect([nav.now, nav.navWad, nav.marketOpen]).toEqual([DEMO_START, 900n * WAD, true]);
    expect(services.ports.shortMarket.capability('short')).toBe('preview');
  });

  it('never substitutes a demo account when a configured chain fails validation', async () => {
    await expect(compose(envOf({ '/config.json': json(complete), '/rpc': chain('0x1') }))).rejects.toThrow('chain-mismatch');
    const offline = await compose(envOf({ '/config.json': json(complete) }));
    expect(offline.source).toMatchObject({ kind: 'fork', chainId: complete.chainId });
    expect(offline.scenario).toBeNull();
  });

  it('builds the fork ports for a healthy fork, with no scenario and a health watch', async () => {
    const fork = await compose(envOf({ '/config.json': json(complete), '/rpc': chain(`0x${complete.chainId.toString(16)}`) }));
    expect(fork.source).toMatchObject({ kind: 'fork', chainId: complete.chainId });
    expect(Object.keys(fork.ports).sort()).toEqual(['factory', 'marketData', 'pool', 'risk', 'seat', 'shortMarket', 'trade']);
    expect(fork.scenario).toBeNull();
    expect(fork.contracts.map((c) => c.label)).toEqual(['Hook', 'Seat', 'Oracle', 'Factory', ...(complete.baskets as unknown as { symbol?: string; name: string }[]).map((b) => `${b.symbol ?? b.name} vault`)]);
    expect(fork.ports.risk.capability('gradeHistory')).toBe('unavailable');
    expect(fork.ports.shortMarket.capability('short')).toBe('preview');
  });
});

describe('seedOf', () => {
  it('reads ?seed= and defaults to 42', () => {
    expect([seedOf(''), seedOf('?seed=7'), seedOf('?seed=0')]).toEqual([42, 7, 0]);
    expect(['?seed=', '?seed=abc', '?seed=-1', '?seed=1.5'].map(seedOf)).toEqual([42, 42, 42, 42]);
  });
});
