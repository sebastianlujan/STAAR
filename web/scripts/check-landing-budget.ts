import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 200 * 1024;
const root = new URL('../.next/', import.meta.url);

// the landing is the static public/landing.html, so the budget guards the app entry at /app
const html = readFileSync(new URL('server/app/app.html', root), 'utf8');
const files = [...new Set([...html.matchAll(/<script[^>]*\ssrc="\/_next\/([^"]+\.js)"/g)].map((m) => m[1]))];

let total = 0;
for (const file of files) {
  const size = gzipSync(readFileSync(new URL(file, root))).length;
  total += size;
  console.log(`${(size / 1024).toFixed(1).padStart(8)} KB  ${file}`);
}
console.log(`${(total / 1024).toFixed(1).padStart(8)} KB  gzip total of the ${files.length} scripts /app loads first (budget 200 KB)`);

if (files.length === 0 || total > BUDGET_BYTES) process.exit(1);
