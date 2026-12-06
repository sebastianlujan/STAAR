// Downloads ticker logos from Logo.dev (free plan, attribution in the footer) into public/logos/
// and writes the list of tickers that have one, so the app only renders logos that exist.
// scripts/logo-tickers.json lists stock tickers ("NVDA") and, for tokens with no ticker,
// a symbol with its issuer's domain ({ "symbol": "USDG", "domain": "paxos.com" }).
//
//   LOGO_DEV_TOKEN=pk_... node scripts/sync-logos.mjs          # fetch missing logos
//   LOGO_DEV_TOKEN=pk_... node scripts/sync-logos.mjs --force  # refetch every logo
//
// Logos are served from our own origin: the CSP allows images from 'self' only, and the token never ships to browsers.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRIES = JSON.parse(readFileSync(resolve(WEB, 'scripts/logo-tickers.json'), 'utf8')).map((entry) => (typeof entry === 'string' ? { symbol: entry } : entry));
const TICKERS = ENTRIES.map((entry) => entry.symbol);
const OUT = resolve(WEB, 'public/logos');
const MANIFEST = resolve(WEB, 'src/interface/ui/atoms/tickerLogos.json');
const SIZE = 128;

const token = process.env.LOGO_DEV_TOKEN;
if (!token) {
  console.error('LOGO_DEV_TOKEN is not set. Create a free publishable key at https://logo.dev and add it to .env.');
  process.exit(1);
}
const force = process.argv.includes('--force');
mkdirSync(OUT, { recursive: true });

const failed = [];
for (const { symbol: ticker, domain } of ENTRIES) {
  const file = resolve(OUT, `${ticker}.png`);
  if (existsSync(file) && !force) continue;
  const path = domain ? encodeURIComponent(domain) : `ticker/${encodeURIComponent(ticker)}`;
  const url = `https://img.logo.dev/${path}?token=${token}&size=${SIZE}&format=png&retina=true`;
  try {
    const res = await fetch(url);
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/png')) throw new Error(`HTTP ${res.status} ${type}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log(`ok   ${ticker}`);
  } catch (error) {
    failed.push(ticker);
    console.warn(`skip ${ticker}: ${error.message}`);
  }
}

const available = readdirSync(OUT)
  .filter((name) => name.endsWith('.png'))
  .map((name) => name.slice(0, -4))
  .filter((ticker) => TICKERS.includes(ticker))
  .sort();
writeFileSync(MANIFEST, `${JSON.stringify(available, null, 2)}\n`);
console.log(`${available.length} of ${TICKERS.length} tickers have a logo${failed.length ? `; missing: ${failed.join(', ')}` : ''}`);
