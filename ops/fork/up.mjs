// Rebuilds the reviewers' fork in one command: anvil from the archive RPC, the demo deployment, the smoke run against
// the real Uniswap periphery, config.json and the fork server. Reruns stop only what the last run started. See README.md.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve } from 'node:path';

const env = process.env;
const REPO = resolve(import.meta.dirname, '../..');
const CONTRACTS = resolve(REPO, 'contracts');
const FORK_URL = env.STARR_FORK_URL || 'https://robinhood.drpc.org';
const ANVIL_PORT = Number(env.STARR_ANVIL_PORT || 8545);
const PORT = Number(env.STARR_PORT || 8095);
const CONFIG = resolve(REPO, env.STARR_CONFIG || 'ops/fork/config.json');
const FULL = env.SMOKE_FULL === 'true';
const RPC = `http://127.0.0.1:${ANVIL_PORT}`;
const RUN = resolve(REPO, 'ops/fork/.run');
const PIDS = resolve(RUN, `${ANVIL_PORT}.json`);
const CHAIN_ID = 466399;
const DEPLOYER = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'; // anvil #0
const FAUCET = '0xa0Ee7A142d267C1f36714E4a8F75612F20a79720'; // anvil #9, the server's faucet sender

const die = (msg) => {
  console.error(`fork:up: ${msg}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const busy = (port) => new Promise((r) => {
  const s = connect(port, '127.0.0.1');
  s.once('connect', () => { s.destroy(); r(true); });
  s.once('error', () => r(false));
});
const post = (url, body) => fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(30_000),
}).then((r) => r.json());
async function rpc(method, params = [], url = RPC) {
  const { result, error } = await post(url, { jsonrpc: '2.0', id: 1, method, params });
  if (error) throw new Error(`${method}: ${error.message}`);
  return result;
}

// ABI words of a return value; enough to read addresses, address arrays and strings.
const words = (hex) => hex.slice(2).match(/.{64}/g);
const num = (w, i) => Number(BigInt(`0x${w[i]}`));
const addr = (w) => `0x${w.slice(24)}`;
const call = (to, data) => rpc('eth_call', [{ to, data }, 'latest']).then(words);
const str = (w) => Buffer.from(w.slice(num(w, 0) / 32 + 1).join(''), 'hex').subarray(0, num(w, num(w, 0) / 32)).toString();

// Stops what the last run on this anvil port started, checking each pid still runs that command.
const MARKS = { anvil: `--port ${ANVIL_PORT}`, server: 'ops/fork/serve.mjs' };
let previous = {};
try { previous = JSON.parse(readFileSync(PIDS, 'utf8')); } catch {}
for (const [name, pid] of Object.entries(previous)) {
  let cmd = '';
  try { cmd = execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }); } catch {}
  if (cmd.includes(MARKS[name])) try { process.kill(pid); } catch {}
}
for (const port of [ANVIL_PORT, PORT]) {
  for (let i = 0; i < 20 && (await busy(port)); i++) await sleep(500);
  if (await busy(port)) die(`port ${port} is in use by a process this script did not start`);
}

mkdirSync(RUN, { recursive: true });
const pids = {};
const log = (name) => resolve(RUN, `${name}-${ANVIL_PORT}.log`);
function start(name, cmd, args, opts) {
  const fd = openSync(log(name), 'w');
  const child = spawn(cmd, args, { detached: true, stdio: ['ignore', fd, fd], ...opts });
  child.unref();
  pids[name] = child.pid;
  writeFileSync(PIDS, JSON.stringify(pids));
  return child;
}

// Forge output goes to the step's log file; the caller gets the exit code and stdout.
function forge(name, args, extraEnv = {}) {
  const fd = openSync(log(name), 'w');
  const child = spawn('forge', args, { cwd: CONTRACTS, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', fd] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  return new Promise((ok) => child.on('close', (code) => {
    writeFileSync(fd, out);
    ok({ code, out });
  }));
}
const tail = (out, n) => out.trimEnd().split('\n').slice(-n).join('\n');
// Runs one script function and prints its console logs. Retried because the archive RPC sometimes routes a read to a
// pruned upstream; forge sends nothing until the simulation passes, so a run that failed there is safe to repeat.
async function script(target, sig, extraEnv, extra = []) {
  const name = sig.replace('()', '');
  const args = ['script', target, '--sig', sig, '--rpc-url', RPC, '--broadcast', '--skip-simulation', '--slow', '--offline'];
  for (let attempt = 1; ; attempt++) {
    const { code, out } = await forge(name, [...args, ...extra], extraEnv);
    if (code === 0) {
      console.log(`--- ${name}${out.split('== Logs ==')[1]?.split(/\n\s*\n/)[0].trimEnd() ?? ''}`);
      return out;
    }
    if (attempt === 3) die(`${name} failed (exit ${code}):\n${tail(out, 30)}\nfull log: ${log(name)}`);
    console.log(`${name} attempt ${attempt} failed, retrying:\n${tail(out, 3)}`);
  }
}
const asDeployer = ['--unlocked', '--sender', DEPLOYER];

// anvil, retried because the keyless archive RPC is flaky; `latest` keeps a current timestamp with --block-time.
for (let attempt = 1; ; attempt++) {
  const child = start('anvil', 'anvil', [
    '--fork-url', FORK_URL, '--chain-id', String(CHAIN_ID), '--block-time', '5', '--mixed-mining',
    '--host', '127.0.0.1', '--port', String(ANVIL_PORT),
  ]);
  let ready = false;
  for (let i = 0; i < 120 && child.exitCode === null && !ready; i++) {
    ready = await rpc('eth_chainId').then((id) => Number(id) === CHAIN_ID, () => false);
    if (!ready) await sleep(1000);
  }
  if (ready) break;
  child.kill();
  if (attempt === 3) die(`anvil did not start from ${FORK_URL}, see ${log('anvil')}`);
  console.log(`anvil attempt ${attempt} failed, retrying`);
}
const forkBlock = Number(await rpc('eth_blockNumber'));
console.log(`anvil on ${RPC}, forked from ${FORK_URL} at block ${forkBlock}`);

// Every default anvil account carries an EIP-7702 delegation on 4663; scripts need plain accounts.
await rpc('anvil_setCode', [DEPLOYER, '0x']);
await rpc('anvil_setCode', [FAUCET, '0x']);

if ((await forge('build', ['build', '--quiet'])).code !== 0) die(`forge build failed, see ${log('build')}`);
const demo = await script('script/Demo.s.sol:Demo', 'demo()', { DEMO_BID: 'false' }, asDeployer);
const d = Object.fromEntries([...demo.matchAll(/export (DEMO_\w+)=(0x[0-9a-fA-F]+)/g)].map((m) => [m[1], m[2]]));
for (const k of ['DEMO_FACTORY', 'DEMO_BASKET', 'DEMO_HOOK', 'DEMO_SEAT', 'DEMO_ORACLE', 'DEMO_POOL_ID']) {
  if (!d[k]) die(`the demo printed no ${k}, see ${log('demo')}`);
}
await script('script/Smoke.s.sol:Smoke', 'smoke()', d);
// The basket each smoke run trades is DEMO_BASKET, so the live DEFN and HBETA get their own runs
for (const [, vault] of demo.matchAll(/basket (?:DEFN|HBETA) (0x[0-9a-fA-F]{40}) pool/g)) {
  await script('script/Smoke.s.sol:Smoke', 'smoke()', { ...d, DEMO_BASKET: vault });
}
if (FULL) {
  await script('script/Smoke.s.sol:Smoke', 'seated()', d);
  await script('script/Smoke.s.sol:Smoke', 'rent()', d, asDeployer);
}

const example = JSON.parse(readFileSync(resolve(REPO, 'ops/fork/config.example.json'), 'utf8'));
// The demo prints `basket <symbol> <vault> pool <poolId>` per basket, Tech first; names, symbols and legs come from chain.
const pools = [...new Map([...demo.matchAll(/basket \w+ (0x[0-9a-fA-F]{40}) pool (0x[0-9a-fA-F]{64})/g)].map((m) => [m[1], m[2]]))];
if (!pools.length) die(`the demo printed no baskets, see ${log('demo')}`);
const symbolOf = async (address) => str(await call(address, '0x95d89b41')); // symbol()
const legsOf = async (vault) => { // legs(): (address[] tokens, uint256[] units)
  const w = await call(vault, '0xf4f33094');
  const at = num(w, 0) / 32;
  return w.slice(at + 1, at + 1 + num(w, at)).map(addr);
};
const legs = [...new Set((await Promise.all(pools.map(([vault]) => legsOf(vault)))).flat())];
const config = {
  ...example,
  faucet: FAUCET,
  tokens: {
    USDG: addr((await call(d.DEMO_HOOK, '0x9c579839'))[0]), // QUOTE()
    legs: await Promise.all(legs.map(async (address) => ({ symbol: await symbolOf(address), address }))),
  },
  oracle: d.DEMO_ORACLE,
  factory: d.DEMO_FACTORY,
  baskets: await Promise.all(pools.map(async ([vault, poolId]) => ({
    symbol: await symbolOf(vault),
    name: str(await call(vault, '0x06fdde03')),
    vault,
    hook: d.DEMO_HOOK,
    seat: d.DEMO_SEAT,
    poolId,
  }))),
};
const configText = `${JSON.stringify(config, null, 2)}\n`;
writeFileSync(CONFIG, configText);

const server = start('server', process.execPath, ['ops/fork/serve.mjs'], {
  cwd: REPO,
  env: { ...env, STARR_PORT: String(PORT), STARR_ANVIL: RPC, STARR_CONFIG: CONFIG },
});
const base = `http://127.0.0.1:${PORT}`;
let served = null;
for (let i = 0; i < 40 && server.exitCode === null && served === null; i++) {
  served = await fetch(`${base}/config.json`).then((r) => (r.ok ? r.text() : null), () => null);
  if (served === null) await sleep(250);
}

// Self-check through the server, the path reviewers use: config, chain id and a fresh address's balance.
if (served !== configText) die(`the server does not serve the new config, see ${log('server')}`);
const chainId = await rpc('eth_chainId', [], `${base}/rpc`);
if (chainId !== '0x71ddf') die(`/rpc answered chain id ${chainId}`);
const fresh = randomBytes(20).toString('hex');
const balance = await rpc('eth_call', [{ to: config.tokens.USDG, data: `0x70a08231${fresh.padStart(64, '0')}` }, 'latest'], `${base}/rpc`);
if (BigInt(balance) !== 0n) die(`fresh address 0x${fresh} holds ${BigInt(balance)} USDG units`);

console.log(`--- fork:up done
anvil   ${RPC} (pid ${pids.anvil}), chain ${CHAIN_ID}, forked from ${FORK_URL} at block ${forkBlock}
server  ${base} (pid ${pids.server}), config ${CONFIG}
baskets ${config.baskets.map((b) => `${b.symbol} ${b.vault}`).join(', ')}
hook    ${d.DEMO_HOOK}, seat ${d.DEMO_SEAT}
oracle  ${d.DEMO_ORACLE}, factory ${d.DEMO_FACTORY}
smoke   passed${FULL ? ' with SMOKE_FULL (time moved: private forks only)' : ''}
checks  /config.json served, /rpc chain id ${chainId}, fresh address 0x${fresh} holds 0 USDG
logs    ${RUN}`);
