import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { expectedChain, readCard } from './chain.mjs';

const HOOK = '0x00000000000000000000000000000000000000a1';
const ORACLE = '0x00000000000000000000000000000000000000a2';
const FACTORY = '0x00000000000000000000000000000000000000a3';
const USDG = '0x00000000000000000000000000000000000000a4';
const BASKETS = ['0x0000000000000000000000000000000000000b01', '0x0000000000000000000000000000000000000b02'];
const SYMBOLS = { [BASKETS[0]]: 'TECH', [BASKETS[1]]: 'HBETA', [USDG]: 'USDG' };

// Selectors as listed in docs/frontend.md section 3
const SEL = {
  registry: '0x06433b1b',
  riskReader: '0x12d05492',
  basketCount: '0x4dab0576',
  basketAt: '0x98342efd',
  poolKeyOf: '0x8652edf9',
  riskOf: '0x9192724e',
  symbol: '0x95d89b41',
  legs: '0xf4f33094',
  marketVariance: '0xc091038e',
  marketState: '0x08fb1b77',
  lastDay: '0x6b0c932d',
  feeByNotch: '0x6584b7cd',
};

const word = (n) => BigInt(n).toString(16).padStart(64, '0');
const words = (...ns) => `0x${ns.map(word).join('')}`;
const text = (s) => `0x${word(32)}${word(s.length)}${Buffer.from(s).toString('hex').padEnd(64, '0')}`;
const reverted = Symbol('reverted');

function chain({ baskets = BASKETS, chainId = '0x1237' } = {}) {
  const calls = [];
  const answer = (to, data) => {
    const sel = data.slice(0, 10);
    const arg = BigInt(`0x${data.slice(10, 74) || 0}`);
    if (to === HOOK && sel === SEL.riskReader) return words(ORACLE);
    if (to === HOOK && sel === SEL.registry) return words(FACTORY);
    if (to === HOOK && sel === SEL.poolKeyOf) return words(arg, USDG, 0x800000, 60, HOOK);
    if (to === HOOK && sel === SEL.feeByNotch) return words(1000 + Number(arg));
    if (to === FACTORY && sel === SEL.basketCount) return words(baskets.length);
    if (to === FACTORY && sel === SEL.basketAt) return words(baskets[Number(arg)]);
    if (to === ORACLE && sel === SEL.riskOf) return words(7, 0);
    if (to === ORACLE && sel === SEL.marketVariance) return words(0);
    if (to === ORACLE && sel === SEL.marketState) return words(0, 30);
    if (to === ORACLE && sel === SEL.lastDay) return words(20790);
    if (sel === SEL.symbol && SYMBOLS[to]) return text(SYMBOLS[to]);
    if (sel === SEL.legs) return words(64, 96, 0, 0);
    return reverted;
  };
  globalThis.fetch = async (_url, { body }) => {
    const { id, method, params } = JSON.parse(body);
    const respond = (result) => Response.json({ jsonrpc: '2.0', id, result });
    if (method === 'eth_chainId') return respond(chainId);
    if (method === 'eth_getBlockByNumber') return respond({ number: '0x10', timestamp: '0x6000' });
    calls.push(params[0]);
    const result = answer(params[0].to, params[0].data);
    return result === reverted ? Response.json({ jsonrpc: '2.0', id, error: { message: 'execution reverted' } }) : respond(result);
  };
  return calls;
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('lists the factory baskets and reads the first by default', async () => {
  const calls = chain();
  const card = await readCard('http://127.0.0.1:8545', HOOK);
  assert.equal(card.basket, BASKETS[0]);
  assert.deepEqual(card.baskets, [
    { address: BASKETS[0], symbol: 'TECH' },
    { address: BASKETS[1], symbol: 'HBETA' },
  ]);
  assert.deepEqual(card.pair, ['TECH', 'USDG']);
  assert.deepEqual(card.risk, { notch: 7, frozen: false });
  assert.equal(card.fees.length, 12);
  const riskOf = calls.find((c) => c.data.startsWith(SEL.riskOf));
  assert.equal(riskOf.data.slice(10), word(BASKETS[0]));
});

test('reads the basket the caller names', async () => {
  chain();
  const card = await readCard('http://127.0.0.1:8545', HOOK, BASKETS[1].toUpperCase().replace('0X', '0x'));
  assert.equal(card.basket, BASKETS[1]);
  assert.deepEqual(card.pair, ['HBETA', 'USDG']);
});

test('never calls the removed per-basket getters', async () => {
  const calls = chain();
  await readCard('http://127.0.0.1:8545', HOOK);
  const removed = ['0xef4050de', '0xf33b3271', '0x33631df4'];
  assert.deepEqual(calls.filter((c) => removed.includes(c.data.slice(0, 10))), []);
});

test('rejects an unknown basket and an empty factory', async () => {
  chain();
  await assert.rejects(readCard('http://127.0.0.1:8545', HOOK, '0x0000000000000000000000000000000000000bff'), /is not a basket/);
  chain({ baskets: [] });
  await assert.rejects(readCard('http://127.0.0.1:8545', HOOK), /lists no baskets/);
});

test('reads nothing from another chain', async () => {
  const calls = chain({ chainId: '0x1' });
  await assert.rejects(readCard('http://127.0.0.1:8545', HOOK), /chain 1/);
  assert.deepEqual(calls, []);
});

test('reads the fork when the expected chain is its id', async () => {
  chain({ chainId: '0x71ddf' });
  assert.equal((await readCard('http://127.0.0.1:8545', HOOK, undefined, 466399)).basket, BASKETS[0]);
  await assert.rejects(readCard('http://127.0.0.1:8545', HOOK), /chain 466399.*Robinhood Chain 4663/s);
});

test('takes the expected chain from a same-origin config, else Robinhood Chain', async () => {
  const serve = (respond) => {
    globalThis.fetch = async (url) => (new URL(url).pathname === '/config.json' ? respond() : Response.error());
  };
  serve(() => Response.json({ chainId: 466399 }));
  assert.equal(await expectedChain('https://app.example'), 466399);
  serve(() => Response.json({ error: 'config not published' }, { status: 503 }));
  assert.equal(await expectedChain('https://app.example'), 4663);
  serve(() => Response.json({ chainId: '466399' }));
  assert.equal(await expectedChain('https://app.example'), 4663);
  serve(() => Response.error());
  assert.equal(await expectedChain('https://app.example'), 4663);
});
