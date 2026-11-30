import { defineProject } from 'vitest/config';

// Coverage on a busy CI runner can take a long page test past the 5 s default; locally the
// default stays, so a test that gets slow is noticed there first.
const TEST_TIMEOUT_MS = process.env.CI ? 15_000 : 5_000;

export default defineProject({
  test: {
    name: 'web',
    environment: 'jsdom',
    testTimeout: TEST_TIMEOUT_MS,
    setupFiles: ['./test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
