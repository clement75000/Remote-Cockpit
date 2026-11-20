import { loadConfig } from './config';
import { composeApp } from './composition-root';

const config = loadConfig(process.env);
if (!config.ok) {
  console.error(
    'Invalid configuration:\n' + config.error.issues.map((issue) => `  - ${issue}`).join('\n'),
  );
  process.exit(1);
}

const { server } = await composeApp(config.value);

if (config.value.host !== '127.0.0.1' && config.value.host !== 'localhost') {
  server.log.warn(
    { host: config.value.host },
    'API is exposed beyond localhost. Device pairing arrives in Phase 1; do not expose on untrusted networks.',
  );
}

const shutdown = async (signal: string): Promise<void> => {
  server.log.info({ signal }, 'shutting down');
  await server.close();
  process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

await server.listen({ host: config.value.host, port: config.value.port });
