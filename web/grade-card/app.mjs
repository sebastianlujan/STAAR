// Renders the card. Chain strings (token symbols) only ever reach the DOM as text nodes.
import { readCard } from './chain.mjs';
import { LETTERS, bandOf, cardOf, feePercent, feePreview, reasonText, volOf } from './model.mjs';

const params = new URLSearchParams(location.search);
const rpcUrl = params.get('rpc') || 'http://127.0.0.1:8545';
const hook = params.get('hook') || '0xa2b0B808f10a49b98dAf4BF210AC3949043d6080';

const $ = (id) => document.getElementById(id);
const h = (tag, props, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const wad = (v) => Number(v) / 1e18;
const pct = (x, d = 1) => (x == null ? 'n/a' : `${(x * 100).toFixed(d)}%`);
const feeText = (pips) => `${feePercent(pips).toFixed(2)}%`;
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
let card;

function validate() {
  if (!/^0x[0-9a-fA-F]{40}$/.test(hook)) throw new Error(`"${hook}" is not an address.`);
  if (!/^https?:\/\/[^\s]+$/.test(rpcUrl)) throw new Error(`"${rpcUrl}" is not an http or https URL.`);
}

const s = (tag, attrs, ...kids) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};
// Leg i wears categorical slot i in both rings and the legend, so colour follows the leg
const slot = (i) => `--k: var(--c${(i % 8) + 1})`;
const RADIUS = 48;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// One ring of non-negative shares, clockwise from the top, a surface gap between segments
function ring(label, parts) {
  let at = 0;
  const arcs = parts.map((p, i) => {
    const len = p.x * CIRCUMFERENCE;
    const arc = s('circle', { cx: 60, cy: 60, r: RADIUS, class: 'seg', style: slot(i), 'stroke-dasharray': `${Math.max(len - 1.5, 0)} ${CIRCUMFERENCE}`, 'stroke-dashoffset': -at }, s('title', {}, `${p.symbol} ${label.toLowerCase()} ${pct(p.x)}`));
    at += len;
    return arc;
  });
  const name = `${label}: ${parts.map((p) => `${p.symbol} ${pct(p.x)}`).join(', ')}`;
  return h('figure', { className: 'ring' }, s('svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': name }, s('g', { transform: 'rotate(-90 60 60)' }, ...arcs), s('text', { x: 60, y: 64, 'text-anchor': 'middle' }, label)));
}

function renderBanner(c) {
  const banner = $('banner');
  banner.hidden = c.state === 'live';
  const head = {
    frozen: 'Frozen: swaps revert. The oracle stops at the first condition; every one that holds is listed.',
    freezing: 'Not frozen yet, but the next poke() freezes the grade.',
    cleared: 'Frozen at the last poke(). No condition holds now, so the next poke() unfreezes it.',
  }[c.state];
  const items = c.reasons.map((r) => {
    const [what, clears] = reasonText(r);
    return h('li', {}, `${what} `, h('span', { className: 'muted' }, `Clears when: ${clears}`));
  });
  const tail = c.reasons.length ? h('p', { className: 'muted' }, 'Then anyone calls poke(basket).') : '';
  banner.replaceChildren(h('strong', { textContent: head ?? '' }), items.length ? h('ul', {}, ...items) : '', tail);
}

function render(c) {
  $('title').textContent = `${c.legs.map((l) => l.symbol).join(', ')} basket`;
  const time = new Date(c.now * 1000).toISOString().slice(0, 16).replace('T', ' ');
  $('meta').textContent = `Prices the ${c.pair.join(' / ')} pool · basket ${short(c.basket)} · block ${c.block} · ${time} UTC`;
  $('letter').textContent = c.letter;
  $('pill').textContent = c.risk.frozen ? 'Frozen' : 'Live';
  $('pill').className = `pill ${c.risk.frozen ? 'frozen' : 'live'}`;
  $('notch').textContent = `Notch ${c.risk.notch} · LP fee ${feeText(c.fee)}`;
  renderBanner(c);

  const capital = c.legs.map((l) => ({ symbol: l.symbol, x: wad(l.weight) }));
  const risk = c.legs.map((l) => ({ symbol: l.symbol, x: l.share }));
  // A hedge has a negative share, which a ring cannot draw; the table still lists it
  const hedged = risk.some((p) => p.x == null || p.x < 0);
  const legRow = (l, i) => h('tr', {}, h('td', {}, h('span', { className: 'sw', ariaHidden: 'true', style: slot(i) }), l.symbol), h('td', { textContent: pct(wad(l.weight)) }), h('td', { textContent: pct(l.share) }));
  $('alloc').replaceChildren(
    h('div', { className: 'rings' }, ring('Capital', capital), hedged ? h('p', { className: 'muted', textContent: 'A leg hedges (negative risk share), so risk has no ring; the table lists it.' }) : ring('Risk', risk)),
    h('table', {}, h('thead', {}, h('tr', {}, ...['Leg', 'Capital', 'Risk'].map((t) => h('th', { textContent: t })))), h('tbody', {}, ...c.legs.map(legRow))),
  );

  const sigma = c.sigma && wad(c.sigma.sigma);
  const stat = (label, value) => [h('dt', { textContent: label }), h('dd', { textContent: value })];
  $('risk').replaceChildren(
    ...[stat('Basket volatility', pct(sigma)), stat('Basket beta', c.sigma ? wad(c.sigma.beta).toFixed(2) : 'n/a'), stat('Notch', `${c.risk.notch} (${c.letter})`), stat('Market volatility', pct(volOf(c.marketVariance)))].map((kids) => h('div', {}, ...kids)),
  );
  const fewest = Math.min(...c.legs.map((l) => l.samples));
  const [band, range] = c.sigma ? bandOf(c.sigma.sigma) : [];
  $('band').textContent = c.sigma
    ? `Volatility ${pct(sigma)} sits in the ${band} band (${range}).${fewest < 30 ? ` A leg has ${fewest} samples, under 30, which adds one notch.` : ''} An upgrade waits out the hysteresis delay.`
    : 'basketSigma reverts while a leg is unregistered.';
  const row = (cells, tag) => h('tr', {}, ...cells.map((t) => h(tag, { textContent: t })));
  $('legs').replaceChildren(
    $('legs').querySelector('caption'),
    h('thead', {}, row(['Leg', 'Volatility', 'Beta', 'Idio vol', 'Samples'], 'th')),
    h('tbody', {}, ...c.legs.map((l) => row([l.symbol, pct(volOf(l.variance)), wad(l.beta).toFixed(2), pct(volOf(l.idio)), String(l.samples)], 'td'))),
  );

  $('fees').replaceChildren(
    ...c.fees.map((f, n) => {
      const li = h('li', {}, h('b', { textContent: LETTERS[n] }), h('span', { textContent: feeText(f) }));
      if (n === c.risk.notch) li.setAttribute('aria-current', 'true');
      return li;
    }),
  );
  const picked = $('token').value;
  $('token').replaceChildren(...c.pair.map((s) => h('option', { textContent: s, value: s })));
  if (c.pair.includes(picked)) $('token').value = picked;
  preview();
}

function preview() {
  if (!card) return;
  const fee = feePreview($('amount').value, card.fee);
  const amount = fee?.toLocaleString('en-US', { maximumFractionDigits: 6 });
  $('fee-out').textContent =
    fee === null
      ? 'Enter an amount of zero or more.'
      : `${card.risk.frozen ? 'Swaps revert while frozen. At this grade the LP fee would be' : 'LP fee:'} ${amount} ${$('token').value} (${feeText(card.fee)} at ${card.letter}).`;
}

async function load() {
  $('refresh').disabled = true;
  try {
    validate();
    card = cardOf(await readCard(rpcUrl, hook));
    render(card);
    $('error').hidden = true;
    $('card').hidden = false;
  } catch (e) {
    card = undefined;
    $('error-msg').textContent = e.message;
    $('error').hidden = false;
    $('card').hidden = $('banner').hidden = true;
    $('pill').textContent = 'No data';
  } finally {
    $('refresh').disabled = false;
  }
}

$('source').textContent = `RPC ${rpcUrl} · hook ${hook}. Set them with ?rpc= and ?hook= in the URL.`;
$('amount').addEventListener('input', preview);
$('token').addEventListener('change', preview);
$('preview').addEventListener('submit', (e) => e.preventDefault());
$('refresh').addEventListener('click', load);
load();
