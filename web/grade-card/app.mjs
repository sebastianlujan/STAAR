// Renders the card. Chain strings (token symbols) only ever reach the DOM as text nodes.
import { expectedChain, readCard } from './chain.mjs';
import { LETTERS, agoText, bandOf, cardOf, feePercent, feePreview, isAllowedRpcUrl, reasonText, volOf } from './model.mjs';

const params = new URLSearchParams(location.search);
const rpcUrl = params.get('rpc') || 'http://127.0.0.1:8545';
const hook = params.get('hook') || '0xD8fB6C63EDCe80F5183B7B54c49ba7c7BB2e20C4';
let basket = params.get('basket');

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
const abbr = (textContent, title) => h('abbr', { textContent, title });
// The on-chain update is poke(), a transaction; the Refresh button only re-reads the chain
const update = () => abbr('update the grade on-chain', 'poke(basket): a public call on the risk oracle');
let card;
let loadedAt;
let expected;

function validate() {
  if (!/^0x[0-9a-fA-F]{40}$/.test(hook)) throw new Error(`"${hook}" is not an address.`);
  if (!isAllowedRpcUrl(rpcUrl)) throw new Error(`"${rpcUrl}" is not an https URL. Plain http works only for localhost, 127.0.0.1 and [::1].`);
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
  // Consequence first, then the cause, then what clears it
  const [head, cause, tail] = {
    frozen: ['Swaps are paused.', "The price data can't be trusted:", ['When every reason clears, anyone can ', update(), ' to resume swaps.']],
    freezing: ['Swaps still work, but the next on-chain update pauses them.', "The price data can't be trusted:", []],
    cleared: ['Swaps are paused, but nothing blocks them now.', ['Anyone can ', update(), ' to resume swaps.'], []],
  }[c.state] ?? ['', '', []];
  const item = (tag, r) => {
    const [what, clears] = reasonText(r);
    return h(tag, {}, `${what} `, h('span', { className: 'muted' }, `Clears when: ${clears}`));
  };
  const [first, ...rest] = c.reasons;
  banner.replaceChildren(
    h('strong', { textContent: head }),
    h('p', {}, ...[cause].flat()),
    first ? item('p', first) : '',
    rest.length ? h('details', {}, h('summary', { textContent: `${rest.length} more reason${rest.length > 1 ? 's' : ''}` }), h('ul', {}, ...rest.map((r) => item('li', r)))) : '',
    tail.length ? h('p', { className: 'muted' }, ...tail) : '',
  );
}

function render(c) {
  $('title').textContent = `${c.legs.map((l) => l.symbol).join(', ')} basket`;
  $('model').textContent = `The basket's risk grade sets the swap fee of the ${c.pair.join(' / ')} pool. Riskier means a higher fee; if the data can't be trusted, swaps pause.`;
  const time = new Date(c.now * 1000).toISOString().slice(0, 16).replace('T', ' ');
  $('meta').textContent = `Read at block ${c.block} · ${time} UTC · basket ${short(c.basket)}`;
  $('letter').textContent = c.letter;
  $('pill').textContent = c.risk.frozen ? 'Swaps paused' : 'Swaps open';
  $('pill').className = `pill ${c.risk.frozen ? 'frozen' : 'live'}`;
  $('notch').replaceChildren(`Grade ${c.letter} · `, abbr(`step ${c.risk.notch + 1} of ${LETTERS.length}`, `Notch ${c.risk.notch} on-chain, from 0 (A+) to 11 (D-)`));
  const picker = $('basket');
  picker.replaceChildren(...c.baskets.map((b) => h('option', { textContent: `${b.symbol} ${short(b.address)}`, value: b.address })));
  picker.value = c.basket;
  picker.hidden = c.baskets.length < 2;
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
  const stat = (value, ...label) => h('div', {}, h('dt', {}, ...label), h('dd', { textContent: value }));
  $('risk').replaceChildren(
    stat(pct(sigma), 'Basket volatility'),
    stat(c.sigma ? wad(c.sigma.beta).toFixed(2) : 'n/a', 'Market sensitivity (', abbr('beta', 'Beta: how many % the basket moves when the market moves 1%'), ')'),
  );
  const fewest = Math.min(...c.legs.map((l) => l.samples));
  const [band, range] = c.sigma ? bandOf(c.sigma.sigma) : [];
  $('band').textContent = c.sigma
    ? `Basket volatility of ${pct(sigma)} a year falls in the ${band} range (${range}); the market's is ${pct(volOf(c.marketVariance))}.${fewest < 30 ? ` A leg has only ${fewest} daily samples, under 30, which adds one step.` : ''} A better grade applies only after a waiting period.`
    : 'Volatility is unavailable while a leg is unregistered.';
  const row = (cells, tag) => h('tr', {}, ...cells.map((t) => h(tag, {}, t)));
  $('legs').replaceChildren(
    $('legs').querySelector('caption'),
    h('thead', {}, row(['Leg', 'Volatility', abbr('Beta', 'How many % the leg moves when the market moves 1%'), abbr('Own volatility', 'Idiosyncratic volatility: the swings the market does not explain'), abbr('Samples', 'Daily returns counted so far')], 'th')),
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
  const input = $('amount');
  const fee = feePreview(input.value, card.fee);
  // A number input reports unparseable text as an empty value plus badInput
  const empty = input.value.trim() === '' && !input.validity.badInput;
  const bad = fee === null && !empty;
  input.setAttribute('aria-invalid', bad);
  $('amount-msg').classList.toggle('bad', bad);
  $('amount-msg').textContent = empty ? 'Enter an amount to see its fee.' : bad ? 'Enter a number of 0 or more.' : '';
  const n = (x) => x.toLocaleString('en-US', { maximumFractionDigits: 6 });
  const token = $('token').value;
  const paused = card.risk.frozen;
  $('fee-out').textContent =
    fee === null
      ? ''
      : `${paused ? 'Swaps are paused. ' : ''}At grade ${card.letter}, a ${n(Number(input.value))} ${token} swap ${paused ? 'would pay' : 'pays'} ${n(fee)} ${token} in fees (${feeText(card.fee)}).`;
}

const tick = () => {
  $('updated').textContent = loadedAt ? `Updated ${agoText((Date.now() - loadedAt) / 1000)}` : '';
};

async function load() {
  const button = $('refresh');
  button.disabled = true;
  button.textContent = 'Refreshing…';
  try {
    validate();
    expected ??= await expectedChain(location.origin);
    card = cardOf(await readCard(rpcUrl, hook, basket, expected));
    render(card);
    loadedAt = Date.now();
    $('error').hidden = $('refresh-err').hidden = true;
    $('card').hidden = $('scale').hidden = false;
  } catch (e) {
    // Keep the last good read on screen and report the failure next to Refresh
    if (card) {
      $('refresh-err').textContent = `Refresh failed: ${e.message} Showing the last good read.`;
      $('refresh-err').hidden = false;
    } else {
      $('error-msg').textContent = e.message;
      $('error').hidden = false;
      $('card').hidden = $('scale').hidden = $('banner').hidden = true;
      $('pill').textContent = 'No data';
      $('notch').textContent = '';
    }
  } finally {
    button.disabled = false;
    button.textContent = 'Refresh';
    tick();
  }
}

$('source').textContent = `RPC ${rpcUrl} · hook ${hook}. Set them with ?rpc=, ?hook= and ?basket= in the URL.`;
$('amount').addEventListener('input', preview);
$('token').addEventListener('change', preview);
$('preview').addEventListener('submit', (e) => e.preventDefault());
$('refresh').addEventListener('click', load);
$('basket').addEventListener('change', (e) => {
  basket = e.target.value;
  load();
});
// The age ticks without re-reading the chain
load().then(() => setInterval(tick, 1000));
