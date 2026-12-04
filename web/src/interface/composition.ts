import type { Ports } from '../application/ports/ports';
import type { ScenarioPort } from '../application/ports/scenario';
import type { PositionStore } from '../application/ports/positionStore';
import type { WalletPort } from '../application/ports/wallet';
import type { Watch } from '../application/ports/capability';
import type { Address } from '../domain/types';
import { createMemoryStorage, createPositionStore } from '../infrastructure/browser/positionStore';
import type { ForkConfig } from '../infrastructure/config';
import type { Eip1193 } from '../infrastructure/fork/wallet';
import { createPreviewShortMarket } from '../infrastructure/preview/shortMarket';

export type DemoReason =
  | 'config-unavailable'
  | 'config-invalid'
  | 'config-incomplete'
  | 'rpc-not-allowed'
  | 'rpc-unreachable'
  | 'chain-mismatch';
export type DataSource =
  | { kind: 'fork'; chainId: number; chainName: string; watchHealth: Watch<'live' | 'offline'> }
  | { kind: 'demo'; reason: DemoReason; seed: number };
export type ContractEntry = { label: string; address: Address };
export type AppServices = { source: DataSource; ports: Ports; wallet: WalletPort; positions: PositionStore; scenario: ScenarioPort | null; contracts: readonly ContractEntry[]; dispose: () => void };
export type ComposeEnv = { origin: string; fetch: typeof fetch; seed: number; ethereum?: Eip1193; storage?: Pick<Storage, 'getItem' | 'setItem'> };
export type Detection = { kind: 'fork'; config: ForkConfig; health: 'live' | 'offline' } | { kind: 'demo'; reason: DemoReason } | { kind: 'unavailable'; config: ForkConfig; reason: 'rpc-not-allowed' | 'chain-mismatch' };

export class ConfiguredForkUnavailable extends Error {
  constructor(readonly chainName: string, readonly reason: string) {
    super(`${chainName} is unavailable: ${reason}`);
  }
}

const DEFAULT_SEED = 42;
const CONFIG_TIMEOUT_MS = 3000;

export function contractsOf({ baskets, oracle, factory }: ForkConfig): ContractEntry[] {
  const [first] = baskets;
  return [
    ...(first ? [{ label: 'Hook', address: first.hook }, { label: 'Seat', address: first.seat }] : []),
    { label: 'Oracle', address: oracle },
    { label: 'Factory', address: factory },
    ...baskets.map((basket) => ({ label: `${basket.symbol ?? basket.name} vault`, address: basket.vault })),
  ];
}

export function seedOf(search: string): number {
  const raw = new URLSearchParams(search).get('seed');
  const seed = raw === null || raw.trim() === '' ? NaN : Number(raw);
  return Number.isSafeInteger(seed) && seed >= 0 ? seed : DEFAULT_SEED;
}

async function readJson(env: ComposeEnv, url: URL, init: RequestInit = {}): Promise<unknown> {
  const response = await env.fetch(url, { ...init, signal: AbortSignal.timeout(CONFIG_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function chainIdOf(env: ComposeEnv, rpc: URL): Promise<string | null> {
  try {
    const answer = await readJson(env, rpc, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
    });
    const result = (answer as { result?: unknown } | null)?.result;
    return typeof result === 'string' ? result : null;
  } catch {
    return null;
  }
}

export async function detectSource(env: ComposeEnv): Promise<Detection> {
  const raw = await readJson(env, new URL('/config.json', env.origin)).catch(() => undefined);
  if (raw === undefined) return { kind: 'demo', reason: 'config-unavailable' };
  // the config schema pulls in zod, which first paint does not need
  const { chainMismatch, isAllowedRpcUrl, isComplete, parseConfig } = await import('../infrastructure/config');
  const parsed = parseConfig(raw);
  if (!parsed.ok) return { kind: 'demo', reason: 'config-invalid' };
  const { config } = parsed;
  if (!isComplete(config)) return { kind: 'demo', reason: 'config-incomplete' };
  if (!isAllowedRpcUrl(config.rpc, env.origin)) return { kind: 'unavailable', config, reason: 'rpc-not-allowed' };
  const chainId = await chainIdOf(env, new URL(config.rpc, env.origin));
  if (chainId === null) return { kind: 'fork', config, health: 'offline' };
  return chainMismatch(chainId, config.chainId) ? { kind: 'unavailable', config, reason: 'chain-mismatch' } : { kind: 'fork', config, health: 'live' };
}

export async function compose(env: ComposeEnv): Promise<AppServices> {
  const detection = await detectSource(env);
  if (detection.kind === 'unavailable') throw new ConfiguredForkUnavailable(detection.config.chainName, detection.reason);
  const positions = createPositionStore(env.storage ?? createMemoryStorage());
  if (detection.kind === 'fork') {
    const { config } = detection;
    const { createForkAdapters } = await import('../infrastructure/fork/index');
    const fork = createForkAdapters(config, { origin: env.origin, fetch: env.fetch, ethereum: env.ethereum, initialHealth: detection.health });
    return {
      source: { kind: 'fork', chainId: config.chainId, chainName: config.chainName, watchHealth: fork.watchHealth },
      ports: { ...fork.ports, shortMarket: createPreviewShortMarket(fork.ports) },
      wallet: fork.wallet,
      positions,
      scenario: null,
      contracts: contractsOf(config),
      dispose: fork.dispose,
    };
  }
  const { createDemoAdapters } = await import('../infrastructure/demo/index');
  const { createDemoWallet } = await import('../infrastructure/demo/wallet');
  const { scenario, ...adapters } = createDemoAdapters({ seed: env.seed });
  return {
    source: { kind: 'demo', reason: detection.reason, seed: env.seed },
    ports: { ...adapters, shortMarket: createPreviewShortMarket(adapters) },
    wallet: createDemoWallet(),
    positions,
    scenario,
    contracts: [],
    dispose: () => undefined,
  };
}
