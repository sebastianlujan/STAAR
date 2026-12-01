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

function bar(x, cls) {
  const b = h('div', { className: `bar ${cls}${x < 0 ? ' neg' : ''}` });
  b.style.setProperty('--x', Math.min(Math.abs(x ?? 0), 1));
  return h('div', { className: 'track', ariaHidden: 'true' }, b);
}
const num = (label, x) => h('span', { className: 'num' }, h('span', { className: 'vh', textContent: `${label} ` }), pct(x));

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

  $('alloc').replaceChildren(
    ...c.legs.map((l) =>
      h('div', { className: 'leg' }, h('b', { textContent: l.symbol }), bar(wad(l.weight), ''), num('Capital weight', wad(l.weight)), bar(l.share, 'risk'), num('Risk contribution', l.share)),
    ),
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
