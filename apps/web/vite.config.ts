import { createLogger, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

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
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': apiTarget,
      '/ws': { target: apiTarget, ws: true },
    },
  },
});
