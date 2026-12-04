/** Server/operator-only collector. No RPC URL or filesystem path comes from browser input. */
import { readFile, mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createPublicClient, http, parseAbi, formatUnits } from 'viem';

const DAY = 86400;
const SHIFT = 64n;
const MASK = (1n << SHIFT) - 1n;
const feedAbi = parseAbi([
  'function decimals() view returns (uint8)',
  'function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)',
  'function getRoundData(uint80) view returns (uint80,int256,uint256,uint256,uint80)',
  'function phaseAggregators(uint16) view returns (address)',
]);
const readAbi = parseAbi([
  'function legs() view returns (address[],uint256[])', 'function feedOf(address) view returns (address)',
  'function symbol() view returns (string)', 'function decimals() view returns (uint8)',
]);

export function dailyObservations(histories, from, through) {
  const cursors = histories.map(() => -1);
  const rows = [];
  for (let day = Math.floor(from / DAY); day * DAY + 75900 <= through; day++) {
    const timestamp = day * DAY + 75900;
    const date = new Date(timestamp * 1000);
    if ([0, 6].includes(date.getUTCDay())) continue;
    const samples = histories.map((history, i) => {
      while (cursors[i] + 1 < history.length && history[cursors[i] + 1].timestamp <= timestamp) cursors[i]++;
      const sample = history[cursors[i]];
      const maxAge = date.getUTCDay() === 1 ? 73 * 3600 : 25 * 3600;
      return sample && timestamp - sample.timestamp <= maxAge ? sample : null;
    });
    const [market, ...legs] = samples;
    rows.push({ date: date.toISOString().slice(0, 10), market: market?.price ?? null,
      marketRound: market?.round ?? null, prices: legs.map((x) => x?.price ?? null),
      rounds: legs.map((x) => x?.round ?? null), complete: samples.every((x) => x !== null) });
  }
  return rows;
}

async function history(client, feed, blockNumber, from) {
  const read = (functionName, args, address = feed) => client.readContract({ address, abi: feedAbi, functionName, args, blockNumber });
  const decimals = await read('decimals');
  let round = await read('latestRoundData');
  const result = [];
  for (let count = 0; count < 100000; count++) {
    if (round[1] <= 0n || round[3] <= 0n) throw new Error('Invalid feed observation');
    const sample = { round: String(round[0]), timestamp: Number(round[3]), price: Number(formatUnits(round[1], decimals)) };
    if (result.length && sample.timestamp > result[result.length - 1].timestamp) throw new Error('Feed timestamps are not monotonic');
    result.push(sample);
    if (sample.timestamp < from) return result.reverse();
    let previous = round[0] - 1n;
    if ((round[0] & MASK) <= 1n) {
      const phase = (round[0] >> SHIFT) - 1n;
      if (phase <= 0n) return result.reverse();
      const aggregator = await read('phaseAggregators', [Number(phase)]);
      const latest = await read('latestRoundData', undefined, aggregator);
      previous = (phase << SHIFT) | (latest[0] & MASK);
    }
    round = await read('getRoundData', [previous]);
    if (round[0] !== previous) throw new Error('Feed round identity mismatch');
  }
  throw new Error('Feed history exceeded 100000 rounds; snapshot was not published');
}

async function main() {
  const { values } = parseArgs({ options: {
    config: { type: 'string' }, rpc: { type: 'string' }, 'market-feed': { type: 'string' }, out: { type: 'string' },
  } });
  if (!values.config || !values.rpc || !/^0x[0-9a-fA-F]{40}$/.test(values['market-feed'] ?? '')) {
    throw new Error('Usage: node scripts/collect-allocation.mjs --config <deployment.json> --rpc <trusted-rpc> --market-feed <SPY-feed> [--out <directory>]');
  }
  const config = JSON.parse(await readFile(values.config, 'utf8'));
  const client = createPublicClient({ transport: http(values.rpc, { timeout: 15000, retryCount: 1 }) });
  if (await client.getChainId() !== config.chainId) throw new Error('Deployment chain mismatch');
  const block = await client.getBlock();
  const from = Number(block.timestamp) - 400 * DAY;
  const marketFeed = values['market-feed'];
  const histories = new Map([[marketFeed.toLowerCase(), await history(client, marketFeed, block.number, from)]]);
  const directory = values.out ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../sim/allocation/data');
  await mkdir(directory, { recursive: true });
  for (const basket of config.baskets) {
    const vault = basket.vault.toLowerCase();
    const [tokens, units] = await client.readContract({ address: vault, abi: readAbi, functionName: 'legs', blockNumber: block.number });
    const assets = [];
    for (const [i, token] of tokens.entries()) {
      const read = (address, functionName, args) => client.readContract({ address, abi: readAbi, functionName, args, blockNumber: block.number });
      const [feed, symbol, decimals] = await Promise.all([read(config.oracle, 'feedOf', [token]), read(token, 'symbol'), read(token, 'decimals')]);
      const key = feed.toLowerCase();
      if (/^0x0{40}$/.test(key)) throw new Error('Unregistered basket asset');
      if (!histories.has(key)) histories.set(key, await history(client, feed, block.number, from));
      assets.push({ token: token.toLowerCase(), symbol, units: Number(formatUnits(units[i], decimals)), feed: key });
    }
    const dataset = { schemaVersion: 1, source: 'live', basket: vault, chainId: config.chainId,
      registry: config.oracle.toLowerCase(), marketFeed: marketFeed.toLowerCase(), block: String(block.number),
      asOf: new Date(Number(block.timestamp) * 1000).toISOString(), assets,
      observations: dailyObservations([histories.get(marketFeed.toLowerCase()), ...assets.map((a) => histories.get(a.feed))], from, Number(block.timestamp)) };
    const filename = path.join(directory, `${config.chainId}-${vault}.json`);
    const temporary = `${filename}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(dataset));
    await rename(temporary, filename);
    console.log(JSON.stringify({ basket: vault, observations: dataset.observations.length,
      complete: dataset.observations.filter((row) => row.complete).length, block: String(block.number) }));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.shortMessage ?? error.message); process.exitCode = 1; });
}
