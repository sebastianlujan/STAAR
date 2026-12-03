import { createServer } from 'node:net';
import { defineConfig } from '@playwright/test';

// set only for the fork project; demo runs and CI leave it unset
const FORK = process.env.STARR_E2E_FORK_ORIGIN;

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => (typeof address === 'object' && address !== null ? resolve(address.port) : reject(new Error('no free port'))));
    });
  });

// workers reload this file, so the port picked once goes through the environment they inherit
if (FORK) process.env.E2E_FORK_PORT ??= String(await freePort());
const PORT = Number((FORK ? process.env.E2E_FORK_PORT : process.env.E2E_PORT) ?? 4317);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: !FORK,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: `http://127.0.0.1:${PORT}`, browserName: 'chromium', reducedMotion: 'reduce', actionTimeout: 10_000, trace: 'retain-on-failure' },
  projects: FORK
    ? [{ name: 'fork', testDir: 'e2e/fork', timeout: 180_000, use: { viewport: { width: 1440, height: 900 } } }]
    : [
        { name: 'phone', testIgnore: 'fork/**', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
        { name: 'desktop', testIgnore: 'fork/**', use: { viewport: { width: 1440, height: 900 } } },
      ],
  // one funded account for the whole run: the faucet grants each address once
  globalSetup: FORK ? './e2e/fork/setup.ts' : undefined,
  workers: FORK ? 1 : undefined,
  webServer: {
    // a production build: no dev overlay over the bottom tabs, and the CSP ships as it does to users
    command: `pnpm exec next build && pnpm exec next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/app`,
    timeout: 300_000,
    stderr: 'ignore',
    reuseExistingServer: !process.env.CI,
    // port 9 (discard) refuses connections, so the app always falls back to seeded demo data
    env: { STARR_FORK_ORIGIN: FORK ?? process.env.STARR_FORK_ORIGIN ?? 'http://127.0.0.1:9', NEXT_TELEMETRY_DISABLED: '1' },
  },
});
