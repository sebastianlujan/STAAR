// Builds the testnet gateway's /config.json from the 46630 deployment files and the periphery. See README.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isAddress } from './policy.mjs';

const REPO = resolve(import.meta.dirname, '../..');
export const TESTNET_CONFIG = 'ops/fork/.run/config-46630.json';
const same = (a, b) => typeof a === 'string' && a.toLowerCase() === b?.toLowerCase();

// Leg symbols come from the keeper's sources, which phase A lists market first, then legs in token order.
export function testnetConfig(deployment, keeper, example) {
  const d = deployment;
  const legs = Array.isArray(d.tokens) ? d.tokens : [];
  const mirrors = Array.isArray(keeper.mirrors) ? keeper.mirrors : [];
  const aligned = keeper.chainId === 46630 && same(keeper.hook, d.hook) && same(mirrors[0]?.mirror, d.marketFeed) &&
    mirrors.length === legs.length + 1 && legs.every((_, i) => same(mirrors[i + 1].mirror, d.feeds?.[i]));
  const addresses = [d.marketFeed, d.quote, d.oracle, d.factory, d.hook, d.seat, d.basket, ...legs];
  if (!aligned || !legs.length || !addresses.every(isAddress) || !/^0x[0-9a-fA-F]{64}$/.test(d.poolId) || typeof d.name !== 'string') {
    throw new Error('the 46630 deployment files are incomplete or disagree; rerun phase B');
  }
  return {
    ...example, // 46630 has the 4663 periphery at the same addresses; the zero faucet stays a placeholder
    chainId: 46630,
    chainName: 'Robinhood Chain testnet',
    rpc: '/rpc',
    tokens: { USDG: d.quote, legs: legs.map((address, i) => ({ symbol: String(mirrors[i + 1].source).split(':').pop(), address })) },
    marketFeed: d.marketFeed,
    oracle: d.oracle,
    factory: d.factory,
    baskets: [{ symbol: d.symbol, name: d.name, vault: d.basket, hook: d.hook, seat: d.seat, poolId: d.poolId }],
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (path) => JSON.parse(readFileSync(resolve(REPO, path), 'utf8'));
  const out = resolve(REPO, process.env.STARR_CONFIG || TESTNET_CONFIG);
  const config = testnetConfig(read('contracts/deployments/46630.json'), read('infra/keeper/deployments/46630.json'), read('ops/fork/config.example.json'));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(config, null, 2)}\n`);
  console.log(`testnet config written to ${out}`);
}
