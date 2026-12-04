import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { AllocationRequest } from '../../application/ports/allocationAnalytics';
import type { AllocationSnapshot } from '../../domain/allocation';
import { allocationSnapshotSchema } from './schema';

const DEMO_BASKET = '0x0000000000000000000000000000000000000b01';
const cache = new Map<string, AllocationSnapshot>();
const pending = new Map<string, Promise<AllocationSnapshot>>();
let active = 0;
const unavailable = (reason: string): AllocationSnapshot => ({ status: 'unavailable', reason });

function python(root: string, input: AllocationRequest, dataset?: unknown): Promise<AllocationSnapshot> {
  return new Promise((resolve) => {
    const executable = process.env.STARR_ANALYTICS_PYTHON ?? path.join(root, '.venv-analytics', 'bin', 'python');
    // Provision Python and sim/allocation explicitly; never trace the repository into a JS deployment.
    const child = spawn(
      // turbopackIgnore: true
      executable,
      ['-m', 'sim.allocation', 'analyze'],
      { cwd: root, env: { ...process.env, OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '1' }, stdio: ['pipe', 'pipe', 'ignore'] },
    );
    let output = '', settled = false;
    const finish = (result: AllocationSnapshot) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(result);
    };
    const timeout = setTimeout(() => { child.kill(); finish(unavailable('Analytics calculation timed out. Try again later.')); }, 15000);
    child.on('error', () => finish(unavailable('Analytics runtime is unavailable.')));
    child.stdin.on('error', () => undefined);
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();
      if (output.length > 1_000_000) { child.kill(); finish(unavailable('Analytics output exceeded its limit.')); }
    });
    child.on('close', (code) => {
      try {
        const result = allocationSnapshotSchema.parse(JSON.parse(output));
        finish(code === 0 || result.status === 'invalid' ? result : unavailable('Analytics calculation failed.'));
      } catch { finish(unavailable('Analytics calculation failed.')); }
    });
    child.stdin.end(JSON.stringify({ ...input, dataset }));
  });
}

export async function compareAllocations(request: AllocationRequest): Promise<AllocationSnapshot> {
  const root = process.env.STARR_PROJECT_ROOT ?? path.resolve(process.cwd(), '..');
  let dataset: unknown;
  let datasetKey = 'demo-v1';
  if (request.source === 'demo') {
    if (request.basket !== DEMO_BASKET) return unavailable('No demo history exists for this basket.');
  } else {
    const file = path.join(process.env.STARR_ANALYTICS_DATA_DIR ?? path.join(root, 'sim/allocation/data'), `${request.chainId}-${request.basket}.json`);
    try {
      const bytes = await readFile(file);
      if (bytes.length > 2_000_000) return unavailable('Analytics dataset exceeds its size limit.');
      const data: unknown = JSON.parse(bytes.toString());
      if (typeof data !== 'object' || data === null || !('basket' in data) || data.basket !== request.basket
          || !('chainId' in data) || data.chainId !== request.chainId || !('source' in data) || data.source !== 'live') {
        return unavailable('Analytics dataset identity mismatch.');
      }
      datasetKey = createHash('sha256').update(bytes).digest('hex');
      // Pass exactly the hashed bytes' parsed value; an atomic collector refresh cannot race the child read.
      dataset = data;
    } catch { return unavailable('Daily price history has not been collected for this basket.'); }
  }
  const key = JSON.stringify([datasetKey, request.source, request.chainId, request.basket, request.cap, request.amount, request.costs]);
  let result = cache.get(key);
  if (!result) {
    let job = pending.get(key);
    if (!job) {
      if (active >= 2) return unavailable('Analytics is busy. Try again shortly.');
      active++;
      job = python(root, request, dataset).finally(() => { active--; pending.delete(key); });
      pending.set(key, job);
    }
    result = await job;
    if (result.status === 'ready' || result.status === 'insufficient') {
      if (cache.size >= 64) cache.delete(cache.keys().next().value!);
      cache.set(key, result);
    }
  }
  if (request.snapshotId && 'snapshotId' in result && request.snapshotId !== result.snapshotId) {
    return unavailable('The dataset changed. Refresh the comparison before continuing.');
  }
  return result;
}
