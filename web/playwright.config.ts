import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4317);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: `http://127.0.0.1:${PORT}`, browserName: 'chromium', reducedMotion: 'reduce', actionTimeout: 10_000, trace: 'retain-on-failure' },
  projects: [
    { name: 'phone', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    // a production build: no dev overlay over the bottom tabs, and the CSP ships as it does to users
    command: `pnpm exec next build && pnpm exec next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/app`,
    timeout: 300_000,
    stderr: 'ignore',
    reuseExistingServer: !process.env.CI,
    // port 9 (discard) refuses connections, so the app always falls back to seeded demo data
    env: { STARR_FORK_ORIGIN: process.env.STARR_FORK_ORIGIN ?? 'http://127.0.0.1:9', NEXT_TELEMETRY_DISABLED: '1' },
  },
});
