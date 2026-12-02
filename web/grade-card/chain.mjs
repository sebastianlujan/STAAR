// Read-only JSON-RPC client with hand-rolled ABI coding for exactly the views the card needs.
import { CHAIN_ID, chainMismatch } from './model.mjs';

const SEL = {
  riskReader: '0x12d05492', // RISK_READER()
  registry: '0x06433b1b', // REGISTRY()
  basketCount: '0x4dab0576', // basketCount()
  basketAt: '0x98342efd', // basketAt(uint256)
  poolKeyOf: '0x8652edf9', // poolKeyOf(address)
  feeByNotch: '0x6584b7cd', // feeByNotch(uint8)
  riskOf: '0x9192724e', // riskOf(address)
  basketSigma: '0xa9b810ca', // basketSigma(address)
  moments: '0xcdeb83df', // moments(address)
  marketVariance: '0xc091038e', // marketVariance()
  marketState: '0x08fb1b77', // marketState()
  feedOf: '0x4b45e8a6', // feedOf(address)
  assetState: '0x74bd94ca', // assetState(address)
  lastDay: '0x6b0c932d', // lastDay()
  legs: '0xf4f33094', // legs()
  latestRoundData: '0xfeaf968c', // latestRoundData()
  symbol: '0x95d89b41', // symbol()
  paused: '0x5c975abb', // paused()
  oraclePaused: '0x7706ba52', // oraclePaused()
};

const arg = (v) => BigInt(v).toString(16).padStart(64, '0');
const word = (hex, i) => BigInt(`0x${hex.slice(2 + 64 * i, 66 + 64 * i)}`);
const addr = (hex, i) => `0x${hex.slice(26 + 64 * i, 66 + 64 * i)}`;
const int = (w) => BigInt.asIntN(256, w);
const utf8 = (h) => new TextDecoder().decode(Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16)));

/** Decodes a `string` return, or a legacy `bytes32` symbol. */
function text(hex) {
  if (hex.length === 66) return utf8(hex.slice(2)).replace(/\0+$/, '');
  const at = 2 + Number(word(hex, 0)) * 2;
  return utf8(hex.slice(at + 64, at + 64 + Number(BigInt(`0x${hex.slice(at, at + 64)}`)) * 2));
}

/** Decodes `(address[], uint256[])`. */
function legsOf(hex) {
  const items = (i) => {
    const at = Number(word(hex, i)) / 32;
    return Array.from({ length: Number(word(hex, at)) }, (_, k) => at + 1 + k);
  };
  return { tokens: items(0).map((k) => addr(hex, k)), units: items(1).map((k) => word(hex, k)) };
}

/** The chain id of a same-origin /config.json (the fork), else Robinhood Chain. */
export async function expectedChain(origin) {
  try {
    const res = await fetch(new URL('/config.json', origin), { signal: AbortSignal.timeout(3000) });
    const { chainId } = res.ok ? await res.json() : {};
    return Number.isSafeInteger(chainId) && chainId > 0 ? chainId : CHAIN_ID;
  } catch {
    return CHAIN_ID;
  }
}

const TIMEOUT_S = 10;
let id = 0;
export async function rpc(url, method, params) {
  const failed = (otherwise) => (e) => {
    throw new Error(e.name === 'TimeoutError' ? `The request timed out: ${url} did not answer within ${TIMEOUT_S} seconds.` : otherwise);
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
    // Also aborts the body read below
    signal: AbortSignal.timeout(TIMEOUT_S * 1000),
  }).catch(failed(`Cannot reach ${url}.`));
  if (!res.ok) throw new Error(`The RPC answered HTTP ${res.status}.`);
  const { result, error } = await res.json().catch(failed(`${url} did not answer with JSON.`));
  // A node reports a reverted call as a JSON-RPC error
  if (error) throw Object.assign(new Error(error.message), { reverted: true });
  return result;
}

// A reverted call reads as `fallback`; a timeout or lost connection fails the whole read instead
const onRevert = (fallback) => (e) => {
  if (!e.reverted) throw e;
  return fallback;
};

const symbolOf = (call, token) =>
  BigInt(token) === 0n
    ? Promise.resolve('ETH')
    : call(token, SEL.symbol).then(text, onRevert(`${token.slice(0, 6)}…${token.slice(-4)}`));

// The oracle counts a failed call or an answer under 32 bytes as set; null marks it unreadable
const flagOf = (call, token, sel) => call(token, sel).then((h) => (h.length >= 66 ? word(h, 0) !== 0n : null), onRevert(null));

async function legOf(call, oracle, token, units) {
  const [feedHex, mom, symbol, paused, oraclePaused] = await Promise.all([
    call(oracle, SEL.feedOf + arg(token)),
    call(oracle, SEL.moments + arg(token)),
    symbolOf(call, token),
    flagOf(call, token, SEL.paused),
    flagOf(call, token, SEL.oraclePaused),
  ]);
  const feed = BigInt(feedHex) === 0n ? null : addr(feedHex, 0);
  const [state, round] = feed
    ? await Promise.all([call(oracle, SEL.assetState + arg(feed)), call(feed, SEL.latestRoundData).catch(onRevert(null))])
    : [null, null];
  const [samples, lastPrice] = state ? [Number(word(state, 1)), word(state, 2)] : [0, 0n];
  const updatedAt = round?.length >= 2 + 64 * 5 ? Number(word(round, 3)) : null;
  const [variance, beta, idio] = [word(mom, 0), int(word(mom, 1)), word(mom, 2)];
  return { token, symbol, units, feed, samples, lastPrice, variance, beta, idio, paused, oraclePaused, updatedAt };
}

/** Reads everything the card shows for one basket of the hook's factory (the first when none is named), at one block. */
export async function readCard(url, hook, wanted, expected = CHAIN_ID) {
  // Contract reads on another chain would show a wrong card, so nothing is read there
  const mismatch = chainMismatch(await rpc(url, 'eth_chainId', []), expected);
  if (mismatch) throw new Error(mismatch);
  const block = await rpc(url, 'eth_getBlockByNumber', ['latest', false]);
  const call = (to, data) => rpc(url, 'eth_call', [{ to, data }, block.number]);
  const [oracleHex, registryHex] = await Promise.all([SEL.riskReader, SEL.registry].map((s) => call(hook, s)));
  if (oracleHex.length < 66) throw new Error(`No hook answers at ${hook}.`);
  const oracle = addr(oracleHex, 0);
  const factory = addr(registryHex, 0);
  const count = Number(word(await call(factory, SEL.basketCount), 0));
  const listed = await Promise.all(Array.from({ length: count }, (_, i) => call(factory, SEL.basketAt + arg(i)).then((h) => addr(h, 0))));
  if (listed.length === 0) throw new Error(`The factory at ${factory} lists no baskets.`);
  const basket = wanted ? listed.find((a) => a.toLowerCase() === wanted.toLowerCase()) : listed[0];
  if (!basket) throw new Error(`${wanted} is not a basket of the factory at ${factory}.`);
  const baskets = await Promise.all(listed.map(async (address) => ({ address, symbol: await symbolOf(call, address) })));
  const [risk, legsHex, mv, ms, ld, sigma, fees, pair] = await Promise.all([
    call(oracle, SEL.riskOf + arg(basket)),
    call(basket, SEL.legs),
    call(oracle, SEL.marketVariance),
    call(oracle, SEL.marketState),
    call(oracle, SEL.lastDay),
    call(oracle, SEL.basketSigma + arg(basket)).catch(onRevert(null)), // reverts while a leg is unregistered
    Promise.all(Array.from({ length: 12 }, (_, n) => call(hook, SEL.feeByNotch + arg(n)))),
    call(hook, SEL.poolKeyOf + arg(basket)).then((key) => Promise.all([0, 1].map((i) => symbolOf(call, addr(key, i))))),
  ]);
  const { tokens, units } = legsOf(legsHex);
  return {
    hook, oracle, factory, basket, baskets, pair,
    block: Number(block.number),
    now: Number(block.timestamp),
    risk: { notch: Number(word(risk, 0)), frozen: word(risk, 1) !== 0n },
    sigma: sigma && { sigma: word(sigma, 0), beta: int(word(sigma, 1)) },
    marketVariance: word(mv, 0),
    marketSamples: Number(word(ms, 1)),
    lastDay: Number(word(ld, 0)),
    fees: fees.map((h) => Number(word(h, 0))),
    legs: await Promise.all(tokens.map((t, i) => legOf(call, oracle, t, units[i]))),
  };
}
