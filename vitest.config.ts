import { defineConfig } from 'vitest/config';

// Coverage on a busy CI runner can take a long page test past the 5 s default; locally the
// default stays, so a test that gets slow is noticed there first.
const TEST_TIMEOUT_MS = process.env.CI ? 15_000 : 5_000;

const CORE_THRESHOLD = { lines: 80, functions: 80, branches: 80, statements: 80 };

export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          testTimeout: TEST_TIMEOUT_MS,
          include: [
            'packages/{shared,domain,application,checklist,performance,maps,simbridge,simconnect,vatsim,infrastructure}/src/**/*.test.ts',
            'apps/api/src/**/*.test.ts',
          ],
        },
      },
      'packages/ui/vitest.config.ts',
      'apps/web/vitest.config.ts',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'lcov'],
      include: ['packages/*/src/**', 'apps/*/src/**'],
      exclude: [
        '**/*.test.{ts,tsx}',
        // Test data (JSON, GeoJSON, VATSpy .dat), not code.
        '**/fixtures/**/*.{json,geojson,dat}',
        '**/index.ts',
        'apps/api/src/main.ts',
        'apps/web/src/main.tsx',
      ],
      // NFR-11: core layers must stay at or above 80 %.
      thresholds: {
        'packages/domain/src/**': CORE_THRESHOLD,
        'packages/application/src/**': CORE_THRESHOLD,
        'packages/checklist/src/**': CORE_THRESHOLD,
        'packages/performance/src/**': CORE_THRESHOLD,
        'packages/maps/src/core/**': CORE_THRESHOLD,
        // Phase 4 exit criterion: taxi clearance parser and route resolver at 90 % or more.
        'packages/maps/src/core/taxi/**': {
          lines: 90,
          statements: 90,
          functions: 90,
          branches: 80,
        },
      },
    },
  },
});
