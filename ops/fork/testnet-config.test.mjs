import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { testnetConfig } from './testnet-config.mjs';

const REPO = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(resolve(REPO, path), 'utf8');
const deployment = JSON.parse(read('contracts/deployments/46630.example.json'));
const keeper = JSON.parse(read('infra/keeper/deployments/46630.example.json'));
const example = JSON.parse(read('ops/fork/config.example.json'));

test('the testnet config is built from the deployment files and the periphery', () => {
  const config = testnetConfig(deployment, keeper, example);
  assert.deepEqual(config, {
    chainId: 46630,
    chainName: 'Robinhood Chain testnet',
    rpc: '/rpc',
    faucet: example.faucet,
    tokens: {
      USDG: deployment.quote,
      legs: [{ symbol: 'NVDA', address: deployment.tokens[0] }, { symbol: 'TSLAon', address: deployment.tokens[1] }],
    },
    periphery: example.periphery,
    marketFeed: deployment.marketFeed,
    oracle: deployment.oracle,
    factory: deployment.factory,
    baskets: [{ symbol: 'TECH', name: 'STARR Tech Basket', vault: deployment.basket, hook: keeper.hook, seat: deployment.seat, poolId: deployment.poolId }],
  });
});

test('the example periphery is the one Deploy._setPeriphery records for 46630', () => {
  const body = read('contracts/script/Deploy.sol').split('function _setPeriphery')[1].split('}')[0];
  const recorded = Object.fromEntries([...body.matchAll(/_p\.(\w+) = (0x[0-9a-fA-F]{40});/g)].map(([, k, v]) => [k, v.toLowerCase()]));
  const { periphery: p } = example;
  assert.deepEqual(recorded, {
    positionManager: p.positionManager.toLowerCase(),
    universalRouter: p.universalRouter.toLowerCase(),
    quoter: p.v4Quoter.toLowerCase(),
    stateView: p.stateView.toLowerCase(),
    permit2: p.permit2.toLowerCase(),
  });
  assert.match(read('docs/testnet.md'), new RegExp(`PoolManager \`${p.poolManager.slice(0, 6)}…${p.poolManager.slice(-4)}\``));
});

test('deployment files that are incomplete or disagree are refused', () => {
  const broken = [
    [{ ...deployment, hook: '0x' + '3'.repeat(40) }, keeper],
    [{ ...deployment, feeds: [...deployment.feeds].reverse() }, keeper],
    [{ ...deployment, tokens: deployment.tokens.slice(1) }, keeper],
    [{ ...deployment, poolId: undefined }, keeper],
    [{ ...deployment, seat: '0x' + '0'.repeat(40) }, keeper],
    [{ marketFeed: deployment.marketFeed, feeds: deployment.feeds, tokens: deployment.tokens, quote: deployment.quote }, keeper],
    [deployment, { ...keeper, chainId: 4663 }],
  ];
  for (const [d, k] of broken) assert.throws(() => testnetConfig(d, k, example), /incomplete or disagree/);
});
