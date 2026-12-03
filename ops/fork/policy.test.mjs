import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DAY_MS, GRANT, MAX_BATCH, faucetTxs, isAddress, mintTxs, rateLimiter, vet } from './policy.mjs';

const A = '0xa0Ee7A142d267C1f36714E4a8F75612F20a79720';
const B = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const req = (method, id = 1) => ({ jsonrpc: '2.0', id, method, params: [] });
const codeOf = (method) => vet(req(method)).out[0]?.error.code;

test('reads and wallet methods pass through', () => {
  const allowed = [
    'eth_call', 'eth_getBlockByNumber', 'eth_getBlockByHash', 'eth_blockNumber', 'eth_chainId', 'eth_getCode',
    'eth_getBalance', 'eth_getStorageAt', 'net_version', 'web3_clientVersion', 'eth_sendRawTransaction',
    'eth_estimateGas', 'eth_gasPrice', 'eth_maxPriorityFeePerGas', 'eth_feeHistory', 'eth_getTransactionCount',
    'eth_getTransactionReceipt', 'eth_getTransactionByHash',
  ];
  for (const m of allowed) assert.equal(vet(req(m)).pass.length, 1, m);
});

test('signing, node control, tracing and log scans get -32601', () => {
  const denied = [
    'eth_sendTransaction', 'eth_accounts', 'eth_sign', 'eth_signTransaction', 'eth_signTypedData_v4',
    'personal_sign', 'personal_unlockAccount', 'anvil_setBalance', 'anvil_impersonateAccount', 'evm_mine',
    'evm_snapshot', 'hardhat_setBalance', 'debug_traceTransaction', 'trace_block', 'txpool_content',
    'eth_getLogs', 'eth_newFilter', 'ETH_CALL', 'eth_call ',
  ];
  for (const m of denied) {
    assert.equal(codeOf(m), -32601, m);
    assert.equal(vet(req(m)).pass.length, 0, m);
  }
});

test('requests are rebuilt from jsonrpc, id, method and params only', () => {
  const { batch, pass } = vet({ jsonrpc: '1.0', id: 'x', method: 'eth_call', params: [{ to: A }, 'latest'], from: A, extra: 1 });
  assert.equal(batch, false);
  assert.deepEqual(pass, [[0, { jsonrpc: '2.0', id: 'x', method: 'eth_call', params: [{ to: A }, 'latest'] }]]);
  assert.deepEqual(vet({ method: 'eth_chainId', params: { a: 1 } }).pass[0][1], { jsonrpc: '2.0', id: null, method: 'eth_chainId', params: [] });
});

test('malformed requests get -32600', () => {
  for (const bad of [null, 7, 'eth_call', [], { id: 1 }, { id: 1, method: 5 }, { id: {}, method: 'eth_call' }]) {
    assert.equal(vet([bad]).out[0].error.code, -32600, JSON.stringify(bad));
  }
});

test('batches keep order, mix verdicts and are capped', () => {
  const { batch, out, pass } = vet([req('eth_chainId', 1), req('anvil_mine', 2), null, req('eth_blockNumber', 4)]);
  assert.equal(batch, true);
  assert.deepEqual(pass.map(([i, r]) => [i, r.id]), [[0, 1], [3, 4]]);
  assert.deepEqual([out[1].id, out[1].error.code, out[2].error.code], [2, -32601, -32600]);
  assert.equal(vet([]), null);
  assert.equal(vet(Array.from({ length: MAX_BATCH }, (_, i) => req('eth_chainId', i))).pass.length, MAX_BATCH);
  assert.equal(vet(Array.from({ length: MAX_BATCH + 1 }, (_, i) => req('eth_chainId', i))), null);
});

test('addresses are 0x plus 40 hex and never zero', () => {
  for (const ok of [A, A.toLowerCase(), A.toUpperCase().replace('0X', '0x')]) assert.ok(isAddress(ok), ok);
  for (const bad of ['0x' + '0'.repeat(40), A.slice(0, 41), A + '0', A.slice(2), A.replace('a', 'g'), ` ${A}`, null, 42]) {
    assert.ok(!isAddress(bad), String(bad));
  }
});

test('faucet grants once per address and three times per IP per day', () => {
  let t = 1_000_000;
  const limit = rateLimiter({ now: () => t });
  assert.ok(limit.take(A, 'ip1'));
  assert.ok(!limit.take(A.toLowerCase(), 'ip2'), 'same address, any case, any IP');
  assert.ok(limit.take(B, 'ip1'));
  assert.ok(limit.take('0x' + '1'.repeat(40), 'ip1'));
  assert.ok(!limit.take('0x' + '2'.repeat(40), 'ip1'), 'fourth grant for one IP');
  assert.ok(limit.take('0x' + '2'.repeat(40), 'ip2'), 'a denied IP does not burn the address');
  t += DAY_MS - 1;
  assert.ok(!limit.take(A, 'ip3'));
  t += 1;
  assert.ok(limit.take(A, 'ip1'), 'window over');
});

test('faucet transactions encode the fixed amounts', () => {
  const config = { faucet: B, tokens: { USDG: '0x' + '1'.repeat(40), legs: [{ symbol: 'SPY', address: '0x' + '2'.repeat(40) }] } };
  const [eth, usdg, leg, ...rest] = faucetTxs(config, A);
  assert.deepEqual(eth, { from: B, to: A, value: '0xb1a2bc2ec50000' });
  const call = (to, amount) => ({ from: B, to, data: `0xa9059cbb${A.slice(2).toLowerCase().padStart(64, '0')}${amount.toString(16).padStart(64, '0')}` });
  assert.deepEqual(usdg, call(config.tokens.USDG, 2_500_000_000n));
  assert.deepEqual(leg, call('0x' + '2'.repeat(40), 2n * 10n ** 18n));
  assert.deepEqual([rest, BigInt(eth.value), GRANT.usdg], [[], 5n * 10n ** 16n, 2_500_000_000n]);
  assert.equal(faucetTxs({ ...config, faucet: '0x' + '0'.repeat(40) }, A), null);
  assert.equal(faucetTxs({ faucet: B, tokens: { USDG: B } }, A), null);
  assert.equal(faucetTxs(null, A), null);
});

test('the testnet gateway passes eth_getLogs only over a bounded range', () => {
  const logs = (filter, max = 5_000) => vet({ jsonrpc: '2.0', id: 1, method: 'eth_getLogs', params: [filter] }, { maxLogRange: max });
  const ok = [
    { fromBlock: '0x0', toBlock: '0x1387', address: A },
    { fromBlock: '0x10', toBlock: '0x10' },
    { blockHash: '0x' + 'ab'.repeat(32) },
  ];
  for (const f of ok) assert.deepEqual(logs(f).pass[0][1].params, [f], JSON.stringify(f));
  const bad = [
    { fromBlock: '0x0', toBlock: '0x1388' },
    { fromBlock: '0x0', toBlock: 'latest' },
    { fromBlock: 'earliest', toBlock: 'latest' },
    { fromBlock: '0x10' },
    {},
    { fromBlock: '0x11', toBlock: '0x10' },
    { fromBlock: '0x01', toBlock: '0x02' },
    { fromBlock: 16, toBlock: 17 },
    { blockHash: '0x' + 'ab'.repeat(32), fromBlock: '0x0', toBlock: '0x0' },
    { blockHash: 'latest' },
  ];
  for (const f of bad) assert.equal(logs(f).out[0].error.code, -32602, JSON.stringify(f));
  assert.equal(vet({ id: 1, method: 'eth_getLogs', params: [] }, { maxLogRange: 10 }).out[0].error.code, -32602);
  assert.equal(logs({ fromBlock: '0x0', toBlock: '0x9' }, 10).pass.length, 1);
  assert.equal(logs({ fromBlock: '0x0', toBlock: '0xa' }, 10).out[0].error.code, -32602);
  assert.equal(vet({ id: 1, method: 'eth_newFilter', params: [{}] }, { maxLogRange: 10 }).out[0].error.code, -32601);
  assert.equal(codeOf('eth_getLogs'), -32601, 'the fork still denies every log scan');
});

test('saved grants survive a new limiter, and malformed ones are dropped', () => {
  let t = 1_000_000;
  const first = rateLimiter({ now: () => t });
  assert.ok(first.take(A, 'ip1'));
  assert.ok(first.take(B, 'ip1'));
  const saved = JSON.parse(JSON.stringify(first.entries()));
  const second = rateLimiter({ now: () => t, saved: [...saved, ['a:x', 'bad'], [7, [1]], null] });
  assert.ok(!second.take(A, 'ip2'), 'address kept');
  assert.ok(second.take('0x' + '1'.repeat(40), 'ip1'));
  assert.ok(!second.take('0x' + '2'.repeat(40), 'ip1'), 'IP count kept');
  t += DAY_MS;
  assert.deepEqual(second.entries(), [], 'expired grants are not saved');
  assert.ok(rateLimiter({ saved: { a: 1 } }).take(A, 'ip1'));
});

test('testnet grants mint under the FaucetToken caps', () => {
  const config = { tokens: { USDG: '0x' + '1'.repeat(40), legs: [{ symbol: 'NVDA', address: '0x' + '2'.repeat(40) }] } };
  const call = (to, amount) => ({ to, data: `0x40c10f19${A.slice(2).toLowerCase().padStart(64, '0')}${amount.toString(16).padStart(64, '0')}` });
  assert.deepEqual(mintTxs(config, A), [call(config.tokens.USDG, GRANT.usdg), call('0x' + '2'.repeat(40), GRANT.leg)]);
  assert.equal(mintTxs({ tokens: { USDG: B } }, A), null);
  assert.equal(mintTxs(config, '0x' + '0'.repeat(40)), null);
  assert.equal(mintTxs(null, A), null);
  const script = readFileSync(new URL('../../contracts/script/Testnet.s.sol', import.meta.url), 'utf8');
  const cap = (name) => {
    const [, units, exp] = script.match(new RegExp(`${name} = ([\\d_]+)e(\\d+);`));
    return BigInt(units.replaceAll('_', '')) * 10n ** BigInt(exp);
  };
  assert.ok(GRANT.usdg <= cap('_USDG_CAP') && GRANT.leg <= cap('_LEG_CAP'));
});
