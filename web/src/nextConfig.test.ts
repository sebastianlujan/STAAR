import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async () => (await import('../next.config')).default;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('next config', () => {
  it('serves the static landing at the root and forwards rpc, config and faucet to the fork origin, loopback by default', async () => {
    const config = await load();
    expect(await config.rewrites?.()).toEqual([
      { source: '/', destination: '/landing.html' },
      { source: '/rpc', destination: 'http://127.0.0.1:8095/rpc' },
      { source: '/config.json', destination: 'http://127.0.0.1:8095/config.json' },
      { source: '/faucet', destination: 'http://127.0.0.1:8095/faucet' },
    ]);
  });

  it('reads STARR_FORK_ORIGIN', async () => {
    vi.stubEnv('STARR_FORK_ORIGIN', 'https://fork.example/');
    const rewrites = await (await load()).rewrites?.();
    expect(rewrites).toContainEqual({ source: '/rpc', destination: 'https://fork.example/rpc' });
  });

  it('ships the static CSP with a same-origin connect-src, no blob and no eval', async () => {
    const [rule] = (await (await load()).headers?.()) ?? [];
    const csp = rule?.headers[0]?.value ?? '';
    expect(csp).toContain("connect-src 'self';");
    expect(csp).not.toContain('blob:');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain('wasm-unsafe-eval');
  });
});
