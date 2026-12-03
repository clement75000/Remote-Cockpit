import { constants, setPriority } from 'node:os';
import { loadConfig } from './config';
import { composeApp } from './composition-root';

const config = loadConfig(process.env);
if (!config.ok) {
  console.error(
    'Invalid configuration:\n' + config.error.issues.map((issue) => `  - ${issue}`).join('\n'),
  );
  process.exit(1);
}

const { server, supervisor, flightPlans, network, servesWebApp } = await composeApp(config.value);

if (config.value.processPriority === 'below-normal') {
  try {
    // Shares the CPU with the simulator: never compete with MSFS for a core.
    setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  } catch (error) {
    server.log.warn({ err: error }, 'could not lower the API process priority');
  }
}
const { host, port, simProvider, devPairingCode } = config.value;

if (host !== '127.0.0.1' && host !== 'localhost') {
  server.log.warn({ host }, 'API is reachable from the network. Only paired devices can use it.');
}
if (devPairingCode !== null) {
  server.log.warn('RC_DEV_PAIRING_CODE is set: the pairing code never rotates. Development only.');
}

const shutdown = async (signal: string): Promise<void> => {
  server.log.info({ signal }, 'shutting down');
  await server.close();
  process.exit(0);
};
// In the log (and so in a problem recording) rather than only on stderr.
process.on('unhandledRejection', (reason) => {
  server.log.error({ err: reason }, 'unhandled promise rejection');
});
process.on('uncaughtException', (error) => {
  server.log.fatal({ err: error }, 'uncaught exception');
  process.exit(1);
});
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await server.listen({ host, port });
} catch (error) {
  const inUse = error instanceof Error && 'code' in error && error.code === 'EADDRINUSE';
  server.log.fatal(
    inUse
      ? `Port ${String(port)} is already in use: another Remote Cockpit API (maybe a leftover mock) is running. Stop it and start again.`
      : error,
  );
  process.exit(1);
}
server.log.info(
  { simProvider, webApp: servesWebApp ? `http://${host}:${String(port)}` : 'not built' },
  'Remote Cockpit API ready',
);
supervisor?.start();
flightPlans.start();
network?.start();
