// Pure request policy for the fork server: no I/O, so every rule is unit-tested.
export const MAX_BATCH = 50;
export const DAY_MS = 86_400_000;

// Reads plus what a wallet needs to sign locally and broadcast. Anything that signs,
// mutates the node or scans history stays out (see README.md for each family).
export const ALLOWED = new Set([
  'eth_call', 'eth_getBlockByNumber', 'eth_getBlockByHash', 'eth_blockNumber', 'eth_chainId',
  'eth_getCode', 'eth_getBalance', 'eth_getStorageAt', 'net_version', 'web3_clientVersion',
  'eth_sendRawTransaction', 'eth_estimateGas', 'eth_gasPrice', 'eth_maxPriorityFeePerGas',
  'eth_feeHistory', 'eth_getTransactionCount', 'eth_getTransactionReceipt', 'eth_getTransactionByHash',
]);

export const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const okId = (id) => id == null || typeof id === 'string' || typeof id === 'number';

const QUANTITY = /^0x(0|[1-9a-fA-F][0-9a-fA-F]*)$/;

// The testnet gateway's `eth_getLogs` rule: one block hash, or hex bounds at most `maxRange` blocks apart, never a tag.
export function boundedLogs(params, maxRange) {
  const f = params[0];
  if (params.length !== 1 || !f || typeof f !== 'object' || Array.isArray(f)) return false;
  if (f.blockHash !== undefined) return f.fromBlock === undefined && f.toBlock === undefined && /^0x[0-9a-fA-F]{64}$/.test(f.blockHash);
  if (!QUANTITY.test(f.fromBlock) || !QUANTITY.test(f.toBlock)) return false;
  const span = BigInt(f.toBlock) - BigInt(f.fromBlock);
  return span >= 0n && span < BigInt(maxRange);
}

// Splits a parsed body into replies decided here (`out`) and rebuilt requests to forward
// (`pass`, as [index, request]). Returns null for an empty or oversized batch.
export function vet(body, { maxLogRange } = {}) {
  const batch = Array.isArray(body);
  const items = batch ? body : [body];
  if (items.length === 0 || items.length > MAX_BATCH) return null;
  const out = new Array(items.length);
  const pass = [];
  items.forEach((it, i) => {
    const id = okId(it?.id) ? (it?.id ?? null) : null;
    if (!it || typeof it !== 'object' || typeof it.method !== 'string' || !okId(it.id)) out[i] = rpcError(id, -32600, 'invalid request');
    else {
      const params = Array.isArray(it.params) ? it.params : [];
      const logs = maxLogRange && it.method === 'eth_getLogs';
      if (!ALLOWED.has(it.method) && !logs) out[i] = rpcError(id, -32601, 'method not allowed');
      else if (logs && !boundedLogs(params, maxLogRange)) out[i] = rpcError(id, -32602, `eth_getLogs needs a blockHash or hex fromBlock and toBlock at most ${maxLogRange} blocks apart`);
      else pass.push([i, { jsonrpc: '2.0', id, method: it.method, params }]);
    }
  });
  return { batch, out, pass };
}

export const isAddress = (a) => typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a) && !/^0x0{40}$/.test(a);

// At most `perAddress` grants per address and `perIp` per client IP in any `windowMs`.
// `saved` is a former `entries()`, so a caller that persists them keeps the limits across restarts.
export function rateLimiter({ perAddress = 1, perIp = 3, windowMs = DAY_MS, now = Date.now, saved = [] } = {}) {
  const valid = (e) => Array.isArray(e) && typeof e[0] === 'string' && Array.isArray(e[1]) && e[1].every(Number.isFinite);
  const grants = new Map(Array.isArray(saved) ? saved.filter(valid) : []);
  const live = (key) => (grants.get(key) ?? []).filter((t) => now() - t < windowMs);
  return {
    // Records the grant and returns true only when both the address and the IP are under their caps.
    take(address, ip) {
      const a = `a:${address.toLowerCase()}`;
      const i = `i:${ip}`;
      const ta = live(a);
      const ti = live(i);
      if (ta.length >= perAddress || ti.length >= perIp) return false;
      grants.set(a, [...ta, now()]);
      grants.set(i, [...ti, now()]);
      return true;
    },
    entries: () => [...grants.keys()].map((k) => [k, live(k)]).filter(([, t]) => t.length),
  };
}

// 0.05 ETH, 2,500 USDG (6 decimals) and 2 of each leg token (18 decimals).
export const GRANT = { eth: 5n * 10n ** 16n, usdg: 2_500n * 10n ** 6n, leg: 2n * 10n ** 18n };
const word = (hex) => hex.padStart(64, '0');
const transfer = (to, amount) => `0xa9059cbb${word(to.slice(2).toLowerCase())}${word(amount.toString(16))}`;

const mint = (to, amount) => `0x40c10f19${word(to.slice(2).toLowerCase())}${word(amount.toString(16))}`;

// The testnet grant: `FaucetToken.mint` calls under its caps (10,000 USDG, 100 per leg), or null without a config.
export function mintTxs(config, to) {
  const usdg = config?.tokens?.USDG;
  const legs = config?.tokens?.legs;
  if (![to, usdg].every(isAddress) || !Array.isArray(legs) || !legs.every((l) => isAddress(l?.address))) return null;
  return [{ to: usdg, data: mint(to, GRANT.usdg) }, ...legs.map((l) => ({ to: l.address, data: mint(to, GRANT.leg) }))];
}

// The transactions one faucet grant sends, or null when the config cannot fund one.
export function faucetTxs(config, to) {
  const from = config?.faucet;
  const usdg = config?.tokens?.USDG;
  const legs = config?.tokens?.legs;
  if (![to, from, usdg].every(isAddress) || !Array.isArray(legs) || !legs.every((l) => isAddress(l?.address))) return null;
  return [
    { from, to, value: `0x${GRANT.eth.toString(16)}` },
    { from, to: usdg, data: transfer(to, GRANT.usdg) },
    ...legs.map((l) => ({ from, to: l.address, data: transfer(to, GRANT.leg) })),
  ];
}
