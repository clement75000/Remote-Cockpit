import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the real API running the Mock provider (simulated A32NX) with the
 * fixed development pairing code from `apps/api/.env.mock`.
 *
 * Ports default to the dev ports, so a running `pnpm dev` session is reused locally. Set
 * `E2E_WEB_PORT` / `E2E_API_PORT` (e.g. 5183 / 4390) to run on fresh, isolated servers instead.
 */
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5173);
const API_PORT = Number(process.env.E2E_API_PORT ?? 4380);
const isolated = WEB_PORT !== 5173 || API_PORT !== 4380;
const reuse = !process.env.CI && !isolated;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Each map page renders WebGL in software (SwiftShader). Two workers keep the long taxi flow
  // from starving the other tests of CPU, locally and on CI runners alike.
  workers: 2,
  // Software-rendered maps are slow on shared runners: give each test a minute by default.
  timeout: 60_000,
  // The same software maps keep the page's main thread busy on CI runners (no GPU): a page opened
  // right after the map can take more than the default 5 s to render. Locally 5 s still holds.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${String(WEB_PORT)}`,
    trace: 'on-first-retry',
    // Software WebGL for MapLibre in headless Chromium.
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  },
  projects: [
    {
      name: 'tablet-landscape',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1180, height: 820 } },
    },
    {
      // Only tests tagged `@layout` depend on the orientation; running the rest again here would
      // double the suite's time for no extra coverage (component tests cover panel layouts).
      name: 'tablet-portrait',
      grep: /@layout/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @remote-cockpit/api start:mock',
      url: `http://127.0.0.1:${String(API_PORT)}/api/v1/health`,
      env: {
        RC_PORT: String(API_PORT),
        RC_DATA_DIR: join(tmpdir(), `remote-cockpit-e2e-${String(API_PORT)}`),
        RC_LOG_LEVEL: 'warn',
        // Never load OpenStreetMap tiles from automated tests (OSM tile usage policy).
        RC_MAP_TILES: 'none',
        // Nor elevation tiles: the terrain test serves its own.
        RC_MAP_TERRAIN: 'none',
        // Ground-only mock loop: the taxi assistant flow is then reachable at any time.
        RC_MOCK_SCENARIO: 'ground',
        // The script runs 3× faster: the taxi flow reaches the holding point sooner.
        RC_MOCK_TIME_SCALE: '3',
      },
      reuseExistingServer: reuse,
      timeout: 60_000,
    },
    {
      // Isolated servers run beside the developer's own `pnpm dev`: Vite's one-dev-server-per-project
      // lock would refuse to start them.
      command: `pnpm exec vite --port ${String(WEB_PORT)} --strictPort${isolated ? ' --bypass-lock' : ''}`,
      url: `http://localhost:${String(WEB_PORT)}`,
      env: { RC_API_URL: `http://127.0.0.1:${String(API_PORT)}` },
      reuseExistingServer: reuse,
      timeout: 60_000,
    },
  ],
});
