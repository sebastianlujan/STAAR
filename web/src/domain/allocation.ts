// Model estimates are independent of the authoritative onchain risk grade.
export type AllocationPoint = {
  id: string;
  weights: number[];
  expectedReturn: number;
  netReturn: number | null;
  volatility: number;
  beta: number | null;
  returnToRisk: number | null;
  riskContributions: number[];
  historicalReturn: number;
  maxDrawdown: number;
  dailyCvar95: number;
  tailCount: number;
};
export type AllocationCosts = { entryUsd: number; exitUsd: number; migrationUsd: number };
export type AllocationMeta = {
  schemaVersion: 1;
  modelVersion: string;
  snapshotId: string;
  source: 'demo' | 'live';
  basket: string;
  chainId: number | null;
  asOf: string;
  block: string | null;
  assets: { token: string; symbol: string; units: number; feed: string }[];
  sampleCount: number;
  missingCount: number;
  confidence: 'limited' | 'standard';
  historyStart: string | null;
  historyEnd: string | null;
};
export type AllocationReady = AllocationMeta & {
  status: 'ready';
  amount: number;
  cap: number;
  costs: AllocationCosts | null;
  frontier: AllocationPoint[];
  current: AllocationPoint;
  equal: AllocationPoint;
  highlights: { minimumRisk: string; highestReturn: string; bestReturnToRisk: string | null; bestNetReturn: string | null };
  solver: { method: string; targets: number; failures: number; tolerance: number };
  benchmark: { symbol: string; historicalReturn: number; maxDrawdown: number; dailyCvar95: number; tailCount: number };
};
export type AllocationSnapshot = AllocationReady | (AllocationMeta & { status: 'insufficient'; reason: string }) | {
  status: 'unavailable' | 'invalid'; reason: string;
};

// Selection uses solved points only; a budget never interpolates an unsupported portfolio.
export function pointWithinBudget(snapshot: AllocationReady, budget: number): AllocationPoint | null {
  const feasible = snapshot.frontier.filter((point) => point.volatility <= budget + 1e-7);
  return feasible.reduce<AllocationPoint | null>((best, point) => best === null || point.expectedReturn > best.expectedReturn ? point : best, null);
}

export function allocationIsStale(snapshot: AllocationMeta, now: number): boolean {
  if (snapshot.source === 'demo') return false;
  if (!snapshot.historyEnd) return true;
  const sampled = Date.parse(`${snapshot.historyEnd}T21:05:00Z`);
  const weekday = new Date(now).getUTCDay();
  const maxAge = [0, 1, 6].includes(weekday) ? 73 : 25;
  return !Number.isFinite(sampled) || sampled > now || now - sampled > maxAge * 3600_000;
}
