import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  WAD,
  agoText,
  cardOf,
  chainMismatch,
  contributionsOf,
  feePercent,
  feePreview,
  frozenReasons,
  gridTime,
  isAllowedRpcUrl,
  isLagging,
  letterOf,
  reasonText,
  sharesOf,
  weightsOf,
} from './model.mjs';

const e18 = (x) => BigInt(Math.round(x * 1e6)) * 10n ** 12n;
const H = 3600;
// Days since the epoch: Thu 2026-11-26 is 20783, Mon 2026-11-30 is 20787
const THU = 20783;
const MON = 20787;
const TUE_NOON = (MON + 1) * 86400 + 12 * H;

const legs = [
  { units: e18(1), lastPrice: e18(600), beta: e18(1.4), idio: e18(0.00004) },
  { units: e18(2), lastPrice: e18(180), beta: e18(2), idio: e18(0.0003) },
  { units: e18(0.5), lastPrice: e18(400), beta: e18(-0.5), idio: e18(0.0002) },
];
const VAR_M = e18(0.00026);

test('capital weights match units * lastPrice and sum to 1', () => {
  const w = weightsOf(legs);
  const total = 600n + 360n + 200n;
  assert.deepEqual(w, [(600n * WAD) / total, (360n * WAD) / total, (200n * WAD) / total]);
  const sum = w.reduce((a, b) => a + b, 0n);
  assert.ok(sum <= WAD && sum >= WAD - 3n);
  assert.deepEqual(weightsOf([{ units: e18(1), lastPrice: 0n }]), [0n]);
});

test('risk contributions sum to 100% with a negative-beta leg', () => {
  const w = weightsOf(legs);
  const { betaB, c } = contributionsOf(w, legs, VAR_M);
  const shares = sharesOf(c);
  assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 0.001);
  assert.ok(shares[2] < 0, 'the hedge leg takes variance out');
  // Contributions add up to the basket variance the oracle annualizes
  const expected = (((betaB * betaB) / WAD) * VAR_M) / WAD + w.reduce((s, x, i) => s + (((x * x) / WAD) * legs[i].idio) / WAD, 0n);
  const sum = c.reduce((a, b) => a + b, 0n);
  assert.ok(Number(sum - expected) / Number(expected) < 1e-9);
  assert.deepEqual(sharesOf([0n, 0n]), [null, null]);
});

test('letters run from A+ to D-', () => {
  assert.deepEqual([0, 1, 4, 7, 10, 11].map(letterOf), ['A+', 'A', 'B', 'C', 'D', 'D-']);
});

test('update age reads just now, then seconds, then minutes', () => {
  assert.deepEqual([0, 4.9, 12.7, 185].map(agoText), ['just now', 'just now', '12 s ago', '3 min ago']);
});

test('fee percent and preview', () => {
  assert.equal(feePercent(5500), 0.55);
  assert.equal(feePreview('1000', 5500), 5.5);
  assert.equal(feePreview(250, 500), 0.125);
  for (const bad of ['', ' ', '-1', 'abc']) assert.equal(feePreview(bad, 500), null);
});

const leg = { symbol: 'QQQ', feed: '0xfeed', samples: 40, paused: false, oraclePaused: false, updatedAt: TUE_NOON - H };
const healthy = { now: TUE_NOON, lastDay: MON, marketSamples: 40, legs: [leg] };
const codes = (patch, legPatch = {}) =>
  frozenReasons({ ...healthy, ...patch, legs: [{ ...leg, ...legPatch }] }).map((r) => r.code);

test('a healthy basket has no freeze reason', () => {
  assert.deepEqual(codes({}), []);
  // Monday morning: the Friday close is 61h old, inside the 73h weekend limit
  assert.deepEqual(codes({ now: MON * 86400 + 10 * H, lastDay: MON - 3 }, { updatedAt: (MON - 3) * 86400 + 21 * H }), []);
});

test('each freeze condition returns its own reason', () => {
  assert.deepEqual(codes({ marketSamples: 0 }), ['market-unsampled']);
  assert.deepEqual(codes({ lastDay: THU }), ['sampling-lag']);
  assert.deepEqual(codes({}, { feed: null }), ['unregistered']);
  assert.deepEqual(codes({}, { samples: 0 }), ['leg-unsampled']);
  assert.deepEqual(codes({}, { paused: true }), ['paused']);
  assert.deepEqual(codes({}, { oraclePaused: true }), ['oracle-paused']);
  assert.deepEqual(codes({}, { paused: null }), ['token-unreadable']);
  assert.deepEqual(codes({}, { updatedAt: null }), ['feed-unreadable']);
  assert.deepEqual(codes({}, { updatedAt: TUE_NOON - 26 * H }), ['stale-feed']);
  // 74h is past the weekend limit on a Monday too
  assert.deepEqual(codes({ now: MON * 86400 + 10 * H, lastDay: MON - 3 }, { updatedAt: MON * 86400 - 64 * H }), ['stale-feed']);
  assert.deepEqual(reasonText({ code: 'paused', leg: 'QQQ' }), ['QQQ is paused.', 'The issuer unpauses the token.']);
});

test('sampling lag starts at the second ready weekday', () => {
  // After Friday, Monday is the pending day and Tuesday's grid time starts the lag
  const tue = gridTime(MON + 1);
  assert.equal(isLagging(MON - 3, tue - 1), false);
  assert.equal(isLagging(MON - 3, tue), true);
  // After Thursday, Friday is pending and the lag starts at Monday's grid time, skipping the weekend
  assert.equal(isLagging(THU, gridTime(MON) - 1), false);
  assert.equal(isLagging(THU, gridTime(MON)), true);
});

test('RPC URLs must be https, or http on this machine', () => {
  for (const ok of ['https://rpc.example.com', 'https://rpc.example.com:8443/rpc', 'http://localhost:8545', 'http://127.0.0.1:8545/', 'http://[::1]:8545']) {
    assert.equal(isAllowedRpcUrl(ok), true, ok);
  }
  const bad = ['http://example.com', 'http://localhost.example.com', 'http://127.0.0.1.example.com', 'javascript:alert(1)', 'file:///etc/hosts', 'wss://rpc.example.com', '//example.com', 'not a url', '', undefined];
  for (const url of bad) assert.equal(isAllowedRpcUrl(url), false, url);
});

test('the card reads only Robinhood Chain 4663', () => {
  assert.equal(chainMismatch('0x1237'), null);
  assert.equal(chainMismatch('0x1'), 'This RPC is chain 1, the card expects Robinhood Chain 4663.');
  assert.equal(chainMismatch('0x7a69'), 'This RPC is chain 31337, the card expects Robinhood Chain 4663.');
  for (const odd of [undefined, null, '', '0x', '4663', 'garbage']) assert.match(chainMismatch(odd), /did not say which chain/);
});

test('the card reads the chain a same-origin config names', () => {
  assert.equal(chainMismatch('0x71ddf', 466399), null);
  assert.equal(chainMismatch('0x1237', 466399), 'This RPC is chain 4663, the card expects chain 466399.');
  assert.match(chainMismatch('garbage', 466399), /did not say which chain it serves; the card expects chain 466399/);
});

test('the card compares the stored flag with live conditions', () => {
  const raw = { ...healthy, risk: { notch: 10, frozen: true }, marketVariance: VAR_M, fees: [...Array(12).keys()].map((n) => 500 * (n + 1)) };
  const live = { ...raw, legs: legs.map((l) => ({ ...l, ...leg })) };
  const card = cardOf(live);
  assert.equal(card.letter, 'D');
  assert.equal(card.fee, 5500);
  assert.equal(card.state, 'cleared');
  assert.equal(cardOf({ ...live, lastDay: THU }).state, 'frozen');
  assert.equal(cardOf({ ...live, lastDay: THU, risk: { notch: 10, frozen: false } }).state, 'freezing');
  assert.equal(cardOf({ ...live, risk: { notch: 10, frozen: false } }).state, 'live');
});
