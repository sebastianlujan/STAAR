// Pure grade-card math and input rules, no I/O. WAD (1e18) values stay BigInt; display values are Numbers.
export const WAD = 10n ** 18n;
export const LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-'];
const DAY = 86400;
const HOUR = 3600;

export const letterOf = (notch) => LETTERS[Math.min(notch, 11)];

/** Age in seconds as "just now", "12 s ago" or "3 min ago". */
export const agoText = (s) => (s < 5 ? 'just now' : s < 60 ? `${Math.floor(s)} s ago` : `${Math.floor(s / 60)} min ago`);

/** Fee in pips (1e6 = 100%) as a percent. */
export const feePercent = (pips) => pips / 1e4;

/** LP fee on an input amount, in the amount's unit; null when the amount is not a non-negative number. */
export function feePreview(amount, pips) {
  const x = String(amount).trim() === '' ? NaN : Number(amount);
  return Number.isFinite(x) && x >= 0 ? (x * pips) / 1e6 : null;
}

/** Annualized volatility of a daily WAD variance, `sqrt(252 * var)`. */
export const volOf = (variance) => Math.sqrt((252 * Number(variance)) / 1e18);

/** Capital weights `units_i * lastPrice_i / sum` in WAD, rounded down like the oracle. */
export function weightsOf(legs) {
  const values = legs.map((l) => l.units * l.lastPrice);
  const total = values.reduce((a, b) => a + b, 0n);
  return values.map((v) => (total === 0n ? 0n : (v * WAD) / total));
}

/** Risk contributions `c_i = w_i*beta_i*beta_b*varM + w_i^2*idio_i` in WAD, with `beta_b = sum w_i*beta_i`. */
export function contributionsOf(weights, legs, marketVariance) {
  const betaB = weights.reduce((s, w, i) => s + (w * legs[i].beta) / WAD, 0n);
  const c = weights.map(
    (w, i) => (((((w * legs[i].beta) / WAD) * betaB) / WAD) * marketVariance) / WAD + (((w * w) / WAD) * legs[i].idio) / WAD,
  );
  return { betaB, c };
}

/** Each value over their sum, as a fraction; null when the sum is zero. */
export function sharesOf(values) {
  const sum = values.reduce((a, b) => a + b, 0n);
  return values.map((v) => (sum === 0n ? null : Number((v * 10n ** 9n) / sum) / 1e9));
}

/** The oracle's volatility band before adjustments: edges belong to the higher band. */
export function bandOf(sigma) {
  const s = Number(sigma) / 1e18;
  return s < 0.12 ? ['A', 'under 12%'] : s < 0.2 ? ['B', '12% to 20%'] : s < 0.3 ? ['C', '20% to 30%'] : ['D', '30% and up'];
}

export const dayOf = (ts) => Math.floor(ts / DAY);
/** 0 is Sunday and 6 is Saturday, as `(d + 4) % 7` in the oracle. */
export const dowOf = (day) => (day + 4) % 7;
export const gridTime = (day) => day * DAY + 75900;
export function weekdayFrom(day) {
  const d = dowOf(day);
  return d === 6 ? day + 2 : d === 0 ? day + 1 : day;
}
/** True once a second ready weekday after `lastDay` is unsampled; one pending day is normal keeper lag. */
export const isLagging = (lastDay, now) => gridTime(weekdayFrom(weekdayFrom(lastDay + 1) + 1)) <= now;
/** Longest feed age: 73h when `now` falls on Saturday, Sunday or Monday, else 25h. */
export const maxFeedAge = (now) => ([6, 0, 1].includes(dowOf(dayOf(now))) ? 73 : 25) * HOUR;

/**
 * Every freeze condition that holds, in the oracle's check order (the oracle stops at the first).
 * A leg's `feed` is null when unregistered; `paused`, `oraclePaused` and `updatedAt` are null when unreadable.
 */
export function frozenReasons({ now, lastDay, marketSamples, legs }) {
  const out = [];
  if (marketSamples === 0) out.push({ code: 'market-unsampled' });
  if (isLagging(lastDay, now)) out.push({ code: 'sampling-lag' });
  for (const leg of legs) {
    const add = (code) => out.push({ code, leg: leg.symbol });
    if (!leg.feed) {
      add('unregistered');
      continue;
    }
    if (leg.samples === 0) add('leg-unsampled');
    if (leg.paused === null || leg.oraclePaused === null) add('token-unreadable');
    if (leg.paused) add('paused');
    if (leg.oraclePaused) add('oracle-paused');
    if (leg.updatedAt === null) add('feed-unreadable');
    else if (leg.updatedAt + maxFeedAge(now) < now) add('stale-feed');
  }
  return out;
}

/** What each condition means and what clears it. */
export const REASONS = {
  'market-unsampled': ['The market price has no daily return recorded yet.', 'A keeper records the first daily market return.'],
  'sampling-lag': ['Daily price records are two or more weekdays behind.', 'A keeper records the missing days.'],
  unregistered: ['{leg} has no registered price feed.', 'The owner registers it, which is only possible before the basket is locked.'],
  'leg-unsampled': ['{leg} has no daily return recorded yet.', 'A keeper records its first daily return.'],
  'token-unreadable': ['{leg} does not say whether it is paused.', 'The token answers its pause checks again.'],
  paused: ['{leg} is paused.', 'The issuer unpauses the token.'],
  'oracle-paused': ['{leg} has its price oracle paused.', 'The issuer resumes the token oracle.'],
  'feed-unreadable': ['The {leg} price feed does not answer.', 'The feed answers again.'],
  'stale-feed': ['The {leg} feed is older than 25h (73h Saturday to Monday).', 'The feed posts a new round.'],
};
export const reasonText = ({ code, leg }) => REASONS[code].map((s) => s.replace('{leg}', leg ?? ''));

/**
 * Stored flag against live conditions: 'live', 'frozen', 'freezing' (the next poke freezes it)
 * or 'cleared' (frozen at the last poke, no condition holds now).
 */
export const stateOf = (frozen, reasons) =>
  frozen ? (reasons.length ? 'frozen' : 'cleared') : reasons.length ? 'freezing' : 'live';

export const CHAIN_ID = 4663; // Robinhood Chain
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** True for an https URL, or an http URL on this machine (a local node or fork). */
export function isAllowedRpcUrl(text) {
  try {
    const { protocol, hostname } = new URL(text);
    return protocol === 'https:' || (protocol === 'http:' && LOCAL_HOSTS.includes(hostname));
  } catch {
    return false;
  }
}

/** Null when an `eth_chainId` answer is the expected chain (Robinhood Chain by default), else why the card will not read it. */
export function chainMismatch(hex, expected = CHAIN_ID) {
  const id = /^0x[0-9a-f]+$/i.test(hex) ? Number(hex) : NaN;
  if (id === expected) return null;
  const name = expected === CHAIN_ID ? `Robinhood Chain ${CHAIN_ID}` : `chain ${expected}`;
  return Number.isSafeInteger(id)
    ? `This RPC is chain ${id}, the card expects ${name}.`
    : `This RPC did not say which chain it serves; the card expects ${name}.`;
}

/** Derives the card from raw chain reads. */
export function cardOf(raw) {
  const weights = weightsOf(raw.legs);
  const { betaB, c } = contributionsOf(weights, raw.legs, raw.marketVariance);
  const shares = sharesOf(c);
  const reasons = frozenReasons(raw);
  return {
    ...raw,
    letter: letterOf(raw.risk.notch),
    fee: raw.fees[raw.risk.notch],
    betaB,
    reasons,
    state: stateOf(raw.risk.frozen, reasons),
    legs: raw.legs.map((l, i) => ({ ...l, weight: weights[i], contribution: c[i], share: shares[i] })),
  };
}
