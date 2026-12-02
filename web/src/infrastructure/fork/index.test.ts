import { describe, expect, it } from 'vitest';
import { parseConfig } from '../config';
import { createForkAdapters } from '.';

const A = (n: number) => `0x${n.toString(16).padStart(40, '0')}`;
const raw = {
  chainId: 466399,
  chainName: 'fork',
  rpc: '/rpc',
  faucet: A(1),
  tokens: { USDG: A(2), legs: [{ symbol: 'QQQ', address: A(3) }] },
  periphery: { poolManager: A(4), positionManager: A(5), universalRouter: A(6), permit2: A(7), v4Quoter: A(8), stateView: A(9) },
  oracle: A(10),
  factory: A(11),
  baskets: [{ name: 'Tech', vault: A(12), hook: A(13), seat: A(14), poolId: `0x${'1'.repeat(64)}` }],
};

describe('createForkAdapters', () => {
  it('wires claimOwed live now the vault ships claim(address,address)', () => {
    const parsed = parseConfig(raw);
    if (!parsed.ok) throw new Error(parsed.error);
    const { ports, dispose } = createForkAdapters(parsed.config, { origin: 'https://starr.test', fetch, ethereum: undefined });
    expect(ports.trade.capability('claimOwed')).toBe('preview');
    dispose();
  });
});
