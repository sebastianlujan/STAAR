import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';

const REPO = resolve(import.meta.dirname, '../..');
const CONFIG = join(mkdtempSync(join(tmpdir(), 'starr-serve-')), 'config.json');
writeFileSync(CONFIG, '{"chainId":46630}\n');

// A stub upstream that records every request and answers each with `0x1`.
const seen = [];
const upstream = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const parsed = JSON.parse(body);
  seen.push(...[parsed].flat().map((r) => r.method));
  const reply = (r) => ({ jsonrpc: '2.0', id: r.id, result: '0x1' });
  res.end(JSON.stringify(Array.isArray(parsed) ? parsed.map(reply) : reply(parsed)));
});
const freePort = () => new Promise((ok) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});
let upstreamUrl;
before(async () => {
  upstreamUrl = `http://127.0.0.1:${await freePort()}/v2/secret-key`;
  await new Promise((ok) => upstream.listen(Number(new URL(upstreamUrl).port), '127.0.0.1', ok));
});
after(() => upstream.close());

// Starts serve.mjs with only these settings and resolves once it listens, with its base URL and output.
async function serve(settings) {
  const port = await freePort();
  const child = spawn(process.execPath, ['ops/fork/serve.mjs'], {
    cwd: REPO,
    env: { PATH: process.env.PATH, STARR_PORT: String(port), STARR_CONFIG: CONFIG, ...settings },
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const code = await new Promise((ok) => {
    child.on('exit', ok);
    child.stdout.on('data', () => out.includes(' on http') && ok(null));
  });
  return { base: `http://127.0.0.1:${port}`, child, code, out: () => out };
}
const rpc = (base, body) => fetch(`${base}/rpc`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const logs = (fromBlock, toBlock) => ({ jsonrpc: '2.0', id: 7, method: 'eth_getLogs', params: [{ fromBlock, toBlock }] });

test('fork mode is unchanged: anvil upstream, no log scans, no testnet defaults', async () => {
  const s = await serve({ STARR_ANVIL: upstreamUrl, STARR_UPSTREAM_RPC: 'http://127.0.0.1:1' });
  try {
    seen.length = 0;
    assert.equal((await rpc(s.base, logs('0x0', '0x1'))).error.code, -32601);
    assert.deepEqual(await rpc(s.base, { jsonrpc: '2.0', id: 1, method: 'eth_chainId' }), { jsonrpc: '2.0', id: 1, result: '0x1' });
    assert.deepEqual(seen, ['eth_chainId']);
    assert.match(s.out(), new RegExp(`/rpc -> ${upstreamUrl}`));
    assert.equal(await fetch(`${s.base}/config.json`).then((r) => r.text()), '{"chainId":46630}\n');
  } finally {
    s.child.kill();
  }
});

test('testnet mode forwards bounded log scans to STARR_UPSTREAM_RPC and never prints it', async () => {
  const s = await serve({ STARR_MODE: 'testnet', STARR_UPSTREAM_RPC: upstreamUrl, STARR_MAX_LOG_RANGE: '100' });
  try {
    seen.length = 0;
    const replies = await rpc(s.base, [logs('0x0', '0x63'), logs('0x0', '0x64'), logs('0x0', 'latest'), { jsonrpc: '2.0', id: 8, method: 'eth_sendTransaction' }]);
    assert.deepEqual(replies.map((r) => r.result ?? r.error.code), ['0x1', -32602, -32602, -32601]);
    assert.deepEqual(seen, ['eth_getLogs']);
    assert.equal((await fetch(`${s.base}/faucet`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 503);
    assert.ok(!s.out().includes('secret-key'), s.out());
  } finally {
    s.child.kill();
  }
});

test('testnet mode refuses to start without an upstream or with a bad log range', async () => {
  assert.equal((await serve({ STARR_MODE: 'testnet' })).code, 1);
  assert.equal((await serve({ STARR_MODE: 'testnet', STARR_UPSTREAM_RPC: upstreamUrl, STARR_MAX_LOG_RANGE: '0' })).code, 1);
});
