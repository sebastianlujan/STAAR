import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';

const REPO = resolve(import.meta.dirname, '../..');
const TMP = mkdtempSync(join(tmpdir(), 'starr-serve-'));
const CONFIG = join(TMP, 'config.json');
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
const children = [];
after(() => {
  upstream.close();
  for (const c of children) c.kill();
});

// Starts serve.mjs with only these settings and resolves once it listens, with its base URL and output.
async function serve(settings) {
  const port = await freePort();
  const child = spawn(process.execPath, ['ops/fork/serve.mjs'], {
    cwd: REPO,
    env: { PATH: process.env.PATH, STARR_PORT: String(port), STARR_CONFIG: CONFIG, ...settings },
  });
  children.push(child);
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
    assert.equal((await fetch(`${s.base}/faucet`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"address":"0x70997970C51812dc3A010C7d01b50e0d17dc79C8"}' })).status, 503);
    assert.ok(!s.out().includes('secret-key'), s.out());
  } finally {
    s.child.kill();
  }
});

test('testnet mode refuses to start without an upstream or with a bad log range', async () => {
  assert.equal((await serve({ STARR_MODE: 'testnet' })).code, 1);
  assert.equal((await serve({ STARR_MODE: 'testnet', STARR_UPSTREAM_RPC: upstreamUrl, STARR_MAX_LOG_RANGE: '0' })).code, 1);
});

const ARTIFACT = resolve(REPO, 'contracts/out/FaucetToken.sol/FaucetToken.json');
const skip = spawnSync('anvil', ['--version']).status !== 0 || !existsSync(ARTIFACT) ? 'needs anvil and the FaucetToken artifact (forge build)' : false;

test('the testnet faucet mints from the relayer key and keeps its limits across restarts', { skip }, async () => {
  const { createPublicClient, encodeDeployData, http } = createRequire(resolve(REPO, 'infra/keeper/package.json'))('viem');
  const { generatePrivateKey, privateKeyToAddress } = createRequire(resolve(REPO, 'infra/keeper/package.json'))('viem/accounts');
  const url = `http://127.0.0.1:${await freePort()}`;
  const anvil = spawn('anvil', ['--host', '127.0.0.1', '--port', new URL(url).port, '--chain-id', '46630', '--silent']);
  children.push(anvil);
  const chain = createPublicClient({ transport: http(url) });
  for (let i = 0; i < 100 && !(await chain.getChainId().catch(() => 0)); i++) await new Promise((ok) => setTimeout(ok, 100));
  const [funder] = await chain.request({ method: 'eth_accounts' });
  const send = async (tx) => chain.waitForTransactionReceipt({ hash: await chain.request({ method: 'eth_sendTransaction', params: [{ from: funder, ...tx }] }) });
  const { abi, bytecode } = JSON.parse(readFileSync(ARTIFACT, 'utf8'));
  const deploy = async (args) => (await send({ data: encodeDeployData({ abi, bytecode: bytecode.object, args }) })).contractAddress;
  const usdg = await deploy(['USDG (STARR testnet)', 'USDG', 6, 10_000n * 10n ** 6n]);
  const leg = await deploy(['NVDA (STARR testnet)', 'NVDA', 18, 100n * 10n ** 18n]);
  const key = generatePrivateKey();
  await send({ to: privateKeyToAddress(key), value: '0xde0b6b3a7640000' });
  const config = join(TMP, 'testnet.json');
  writeFileSync(config, JSON.stringify({ tokens: { USDG: usdg, legs: [{ symbol: 'NVDA', address: leg }] } }));
  const settings = { STARR_MODE: 'testnet', STARR_UPSTREAM_RPC: url, STARR_CONFIG: config, STARR_FAUCET_STATE: join(TMP, 'limits.json'), STARR_FAUCET_KEY: key };
  const claim = (s, address) => fetch(`${s.base}/faucet`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }) });
  const fresh = () => privateKeyToAddress(generatePrivateKey());

  const user = fresh();
  let s = await serve(settings);
  const granted = await claim(s, user);
  assert.equal(granted.status, 200);
  const { hashes, gasFaucet } = await granted.json();
  assert.equal(gasFaucet, 'https://faucet.testnet.chain.robinhood.com');
  for (const hash of hashes) assert.equal((await chain.waitForTransactionReceipt({ hash })).status, 'success');
  const balanceOf = (token) => chain.readContract({ address: token, abi, functionName: 'balanceOf', args: [user] });
  assert.deepEqual([await balanceOf(usdg), await balanceOf(leg)], [2_500n * 10n ** 6n, 2n * 10n ** 18n]);
  assert.equal((await claim(s, user)).status, 429);
  assert.equal((await claim(s, '0x1234')).status, 400);
  assert.ok(!s.out().includes(key.slice(2)));
  s.child.kill();

  s = await serve(settings);
  assert.equal((await claim(s, user)).status, 429, 'the limit survives a restart');
  s.child.kill();
  for (const missing of [{ STARR_FAUCET_KEY: '' }, { STARR_CONFIG: join(TMP, 'none.json') }]) {
    s = await serve({ ...settings, ...missing });
    assert.equal((await claim(s, fresh())).status, 503);
    s.child.kill();
  }
  assert.equal((await serve({ ...settings, STARR_FAUCET_KEY: '0x1234' })).code, 1, 'a malformed key stops the start');
  anvil.kill();
});
