// Fork server: static frontend, wallet-safe JSON-RPC proxy, faucet and deployment config.
// Binds 127.0.0.1 only; the Cloudflare tunnel is the only public path. See README.md.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, resolve, sep } from 'node:path';
import { faucetTxs, isAddress, mintTxs, rateLimiter, rpcError, vet } from './policy.mjs';
import { TESTNET_CONFIG } from './testnet-config.mjs';

const env = process.env;
const REPO = resolve(import.meta.dirname, '../..');
const HOST = '127.0.0.1';
const PORT = Number(env.STARR_PORT || 8095);
// Testnet mode is the 46630 gateway: a keyed upstream in place of anvil, and bounded eth_getLogs.
const TESTNET = env.STARR_MODE === 'testnet';
const UPSTREAM = TESTNET ? env.STARR_UPSTREAM_RPC : env.STARR_ANVIL || 'http://127.0.0.1:8545';
const MAX_LOG_RANGE = TESTNET ? Number(env.STARR_MAX_LOG_RANGE || 5_000) : undefined;
const FAUCET_KEY = env.STARR_FAUCET_KEY;
if (TESTNET && (!UPSTREAM || !Number.isSafeInteger(MAX_LOG_RANGE) || MAX_LOG_RANGE < 1 || (FAUCET_KEY && !/^0x[0-9a-fA-F]{64}$/.test(FAUCET_KEY)))) {
  console.error('serve: testnet mode needs STARR_UPSTREAM_RPC, a positive integer STARR_MAX_LOG_RANGE and, if set, a 0x-prefixed 32-byte STARR_FAUCET_KEY');
  process.exit(1);
}
const LIMITS = resolve(REPO, env.STARR_FAUCET_STATE || 'ops/fork/.run/faucet-46630.json');
const GAS_FAUCET = 'https://faucet.testnet.chain.robinhood.com';
const ROOT = await realpath(resolve(REPO, env.STARR_WEB_ROOT || 'web/grade-card'));
const CONFIG = resolve(REPO, env.STARR_CONFIG || (TESTNET ? TESTNET_CONFIG : 'ops/fork/config.json'));
const MAX_BODY = 64 * 1024;
const CORS = { 'access-control-allow-origin': '*' };
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const send = (res, status, type, body, headers) => {
  res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...headers });
  res.end(body);
};
const json = (res, status, obj, headers) => send(res, status, 'application/json', JSON.stringify(obj), headers);

async function serveStatic(req, res) {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    return send(res, 400, 'text/plain', 'bad request');
  }
  if (path.includes('\0')) return send(res, 400, 'text/plain', 'bad request');
  if (path === '/') path = '/index.html';
  const type = TYPES[extname(path).toLowerCase()];
  const file = resolve(ROOT, '.' + path);
  if (!type || !file.startsWith(ROOT + sep)) return send(res, 404, 'text/plain', 'not found');
  try {
    const real = await realpath(file); // reject symlinks that escape ROOT
    if (!real.startsWith(ROOT + sep) || !(await stat(real)).isFile()) throw new Error('outside');
    const body = await readFile(real);
    return send(res, 200, type, req.method === 'HEAD' ? undefined : body);
  } catch {
    return send(res, 404, 'text/plain', 'not found');
  }
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function forward(payload) {
  const r = await fetch(UPSTREAM, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });
  return r.json();
}

async function proxyRpc(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (e) {
    const big = e.message === 'too large';
    return json(res, big ? 413 : 400, rpcError(null, big ? -32600 : -32700, big ? 'request too large' : 'parse error'), CORS);
  }
  const vetted = vet(body, { maxLogRange: MAX_LOG_RANGE });
  if (!vetted) return json(res, 400, rpcError(null, -32600, 'invalid request'), CORS);
  // Denied requests never reach the upstream; allowed ones go out rebuilt from vetted fields only.
  const { batch, out, pass } = vetted;
  if (pass.length) {
    try {
      const replies = await forward(pass.map(([, r]) => r));
      const list = Array.isArray(replies) ? replies : [replies];
      pass.forEach(([i, r], k) => { out[i] = list.find((x) => x && x.id === r.id) ?? list[k] ?? rpcError(r.id, -32603, 'no reply'); });
    } catch {
      pass.forEach(([i, r]) => { out[i] = rpcError(r.id, -32603, 'upstream unavailable'); });
    }
  }
  return json(res, 200, batch ? out : out[0], CORS);
}

const loadConfig = () => readFile(CONFIG, 'utf8').then(JSON.parse).catch(() => null);
let saved = [];
if (TESTNET) try { saved = JSON.parse(readFileSync(LIMITS, 'utf8')); } catch {}
const limiter = rateLimiter({ saved });
// Written before any mint is sent, and replaced whole by a rename, so a crash never loses a grant.
const saveLimits = () => {
  mkdirSync(dirname(LIMITS), { recursive: true });
  writeFileSync(`${LIMITS}.tmp`, JSON.stringify(limiter.entries()));
  renameSync(`${LIMITS}.tmp`, LIMITS);
};
let relayer;
// The testnet faucet signs locally with viem (the keeper's copy, so no new dependency) and nonces kept in process.
const relayerOf = () => {
  if (!FAUCET_KEY || relayer) return relayer ?? null;
  const require = createRequire(resolve(REPO, 'infra/keeper/package.json'));
  const { createWalletClient, defineChain, http, nonceManager } = require('viem');
  const chain = defineChain({ id: 46630, name: 'Robinhood Chain testnet', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [UPSTREAM] } } });
  const account = require('viem/accounts').privateKeyToAccount(FAUCET_KEY, { nonceManager });
  return (relayer = createWalletClient({ account, chain, transport: http(UPSTREAM, { timeout: 30_000 }) }));
};
let queue = Promise.resolve();
// One grant at a time, so the faucet account's nonces never race.
const enqueue = (fn) => {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
};

async function faucet(req, res) {
  if (!String(req.headers['content-type']).startsWith('application/json')) return json(res, 415, { error: 'expected application/json' });
  let address;
  try {
    address = JSON.parse(await readBody(req))?.address;
  } catch {
    return json(res, 400, { error: 'bad request' });
  }
  if (!isAddress(address)) return json(res, 400, { error: 'invalid address' });
  const txs = (TESTNET ? mintTxs : faucetTxs)(await loadConfig(), address);
  const client = TESTNET ? relayerOf() : null;
  if (!txs || (TESTNET && !client)) return json(res, 503, { error: 'faucet not configured' });
  if (!limiter.take(address, req.headers['cf-connecting-ip'] || req.socket.remoteAddress)) {
    return json(res, 429, { error: 'faucet already used, try again in 24 hours' });
  }
  if (TESTNET) saveLimits();
  try {
    // Local eth_sendTransaction from the faucet account straight to anvil, never via /rpc.
    const hashes = await enqueue(async () => {
      const sent = [];
      for (const tx of txs) {
        if (client) {
          sent.push(await client.sendTransaction(tx));
          continue;
        }
        const r = await forward({ jsonrpc: '2.0', id: 1, method: 'eth_sendTransaction', params: [tx] });
        if (!r.result) throw new Error(r.error?.message ?? 'no result');
        sent.push(r.result);
      }
      return sent;
    });
    // Gas ETH is not ours to give on 46630, so the answer points at Robinhood's faucet.
    return json(res, 200, TESTNET ? { hashes, gasFaucet: GAS_FAUCET } : { hashes });
  } catch {
    return json(res, 502, { error: 'faucet transfer failed' });
  }
}

async function serveConfig(req, res) {
  const body = await readFile(CONFIG).catch(() => null);
  if (!body) return json(res, 503, { error: 'config not published' });
  return send(res, 200, 'application/json', req.method === 'HEAD' ? undefined : body);
}

createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/rpc') {
    if (req.method === 'OPTIONS') {
      return send(res, 204, 'text/plain', undefined, { ...CORS, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' });
    }
    if (req.method !== 'POST') return send(res, 405, 'text/plain', 'method not allowed', CORS);
    return proxyRpc(req, res).catch(() => json(res, 500, rpcError(null, -32603, 'internal error'), CORS));
  }
  if (path === '/faucet') {
    if (req.method !== 'POST') return send(res, 405, 'text/plain', 'method not allowed');
    return faucet(req, res).catch(() => json(res, 500, { error: 'internal error' }));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'text/plain', 'method not allowed');
  if (path === '/config.json') return serveConfig(req, res).catch(() => send(res, 500, 'text/plain', 'internal error'));
  return serveStatic(req, res).catch(() => send(res, 500, 'text/plain', 'internal error'));
}).listen(PORT, HOST, () => console.log(`fork server on http://${HOST}:${PORT}: ${ROOT}, /rpc -> ${TESTNET ? 'STARR_UPSTREAM_RPC (testnet)' : UPSTREAM}, config ${CONFIG}`));
