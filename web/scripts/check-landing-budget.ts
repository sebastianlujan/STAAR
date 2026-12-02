import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 200 * 1024;
const root = new URL('../.next/', import.meta.url);

const html = readFileSync(new URL('server/app/index.html', root), 'utf8');
const files = [...new Set([...html.matchAll(/<script[^>]*\ssrc="\/_next\/([^"]+\.js)"/g)].map((m) => m[1]))];

let total = 0;
for (const file of files) {
  const size = gzipSync(readFileSync(new URL(file, root))).length;
  total += size;
  console.log(`${(size / 1024).toFixed(1).padStart(8)} KB  ${file}`);
}
console.log(`${(total / 1024).toFixed(1).padStart(8)} KB  total of ${files.length} scripts (budget 200 KB)`);

if (files.length === 0 || total > BUDGET_BYTES) process.exit(1);
