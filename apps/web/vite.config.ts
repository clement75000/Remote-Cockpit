import { execFileSync } from 'node:child_process';
import { createLogger, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * `abc1234`, `abc1234-dirty`, `RC_BUILD_COMMIT` without git, else `unknown`. Problem reports
 * carry it next to the API's, so a browser still running an old build is visible.
 */
function buildCommit(): string {
  const git = (...args: string[]): string =>
    execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' }).trim();
  try {
    const dirty = git('status', '--porcelain', '--untracked-files=no') !== '';
    return `${git('rev-parse', '--short', 'HEAD')}${dirty ? '-dirty' : ''}`;
  } catch {
    return process.env.RC_BUILD_COMMIT ?? 'unknown';
  }
}

const apiTarget = process.env.RC_API_URL ?? 'http://127.0.0.1:4380';

/**
 * Vite logs a stack trace each time a browser closes its WebSocket while the API is still
 * streaming telemetry through the proxy (EPIPE, ECONNRESET, or ECONNABORTED on Windows). That is
 * a normal disconnect (every closed tab, every e2e test), so drop those lines; every other error
 * is still logged.
 */
const DISCONNECT_CODES = new Set(['EPIPE', 'ECONNRESET', 'ECONNABORTED']);
const logger = createLogger();
const logError = logger.error.bind(logger);
logger.error = (message, options) => {
  const error = options?.error;
  const code = error && 'code' in error && typeof error.code === 'string' ? error.code : null;
  if (message.includes('ws proxy') && code !== null && DISCONNECT_CODES.has(code)) return;
  logError(message, options);
};

export default defineConfig({
  customLogger: logger,
  plugins: [react()],
  define: { __RC_WEB_COMMIT__: JSON.stringify(buildCommit()) },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': apiTarget,
      '/ws': { target: apiTarget, ws: true },
    },
  },
});
