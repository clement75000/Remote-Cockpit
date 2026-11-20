import { join } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import {
  AircraftStateService,
  EventBus,
  PairingService,
  SimulatorSupervisor,
  createGetSystemHealth,
  type Clock,
  type CryptoPort,
  type DeviceRepository,
  type ISimulatorProvider,
  type PairingCode,
  type Scheduler,
} from '@remote-cockpit/application';
import {
  JsonFileDeviceRepository,
  MockSimulatorProvider,
  NodeCrypto,
  systemClock,
  systemScheduler,
} from '@remote-cockpit/infrastructure';
import { SimBridgeClient, SimBridgeProvider } from '@remote-cockpit/simbridge';
import { NodeSimConnectConnector, SimConnectTransport } from '@remote-cockpit/simconnect';
import type { AppConfig, SimProviderSetting } from './config';
import { aircraftRoutes } from './http/aircraft.routes';
import { healthRoutes } from './http/health.routes';
import { mapRoutes, resolveMapSources } from './http/map.routes';
import { pairingRoutes } from './http/pairing.routes';
import { registerWebApp } from './http/web-app';
import { websocketGateway } from './ws/gateway';

export const API_VERSION = '0.1.0';

/** Test seams. Anything not overridden is built from configuration. */
export interface CompositionOverrides {
  readonly clock?: Clock;
  readonly scheduler?: Scheduler;
  readonly provider?: ISimulatorProvider | null;
  readonly crypto?: CryptoPort;
  readonly devices?: DeviceRepository;
  readonly onPairingCode?: (code: PairingCode) => void;
}

export interface ComposedApp {
  readonly server: FastifyInstance;
  readonly eventBus: EventBus;
  readonly pairing: PairingService;
  /** `null` when `RC_SIM_PROVIDER=none`. Started by `main.ts`, not here, so tests stay in control. */
  readonly supervisor: SimulatorSupervisor | null;
  readonly servesWebApp: boolean;
}

interface ProviderDeps {
  readonly config: AppConfig;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
}

/** One factory per `RC_SIM_PROVIDER` value; the Record type makes the mapping exhaustive. */
const providerFactories: Readonly<
  Record<SimProviderSetting, (deps: ProviderDeps) => ISimulatorProvider | null>
> = {
  none: () => null,
  mock: ({ clock, scheduler }) => new MockSimulatorProvider({ clock, scheduler }),
  simbridge: ({ config, clock, scheduler }) =>
    new SimBridgeProvider({
      stateTransport: new SimConnectTransport({ connector: new NodeSimConnectConnector(), clock }),
      simBridge: new SimBridgeClient({ baseUrl: config.simBridgeUrl }),
      scheduler,
    }),
};

function logPairingCode(server: FastifyInstance): (code: PairingCode) => void {
  return (code) => {
    const until = new Date(code.expiresAt).toLocaleTimeString();
    const spaced = `${code.code.slice(0, 3)} ${code.code.slice(3)}`;
    server.log.info(`Pairing code: ${spaced} (valid until ${until})`);
  };
}

/**
 * The single place where the object graph is assembled (ADR-0004). Everything below receives its
 * dependencies through parameters; nothing reaches for globals.
 */
export async function composeApp(
  config: AppConfig,
  overrides: CompositionOverrides = {},
): Promise<ComposedApp> {
  const clock = overrides.clock ?? systemClock;
  const scheduler = overrides.scheduler ?? systemScheduler;
  const provider =
    overrides.provider === undefined
      ? providerFactories[config.simProvider]({ config, clock, scheduler })
      : overrides.provider;

  const server = Fastify({
    logger: config.logLevel === 'silent' ? false : { level: config.logLevel },
  });
  const eventBus = new EventBus({
    onHandlerError: (error, event) => {
      server.log.error({ err: error, event: event.type }, 'event handler failed');
    },
  });

  // Services subscribe before the provider can emit, so they never miss the first events.
  const aircraftState = new AircraftStateService(eventBus);
  if (provider) {
    provider.onEvent((event) => {
      eventBus.publish(event);
    });
  }
  const supervisor = provider
    ? new SimulatorSupervisor(provider, scheduler, {
        onAttemptFailed: (error, retryInMs) => {
          server.log.debug({ error, retryInMs }, 'simulator not reachable, retrying');
        },
      })
    : null;

  const pairing = new PairingService({
    clock,
    crypto: overrides.crypto ?? new NodeCrypto(),
    devices:
      overrides.devices ?? new JsonFileDeviceRepository(join(config.dataDir, 'devices.json')),
    onCodeIssued: overrides.onPairingCode ?? logPairingCode(server),
    ...(config.devPairingCode === null ? {} : { fixedCode: config.devPairingCode }),
  });

  const getSystemHealth = createGetSystemHealth({
    clock,
    startedAt: clock.now(),
    version: API_VERSION,
    provider,
  });

  await server.register(cors, { origin: [...config.webOrigins] });
  await server.register(websocket, { options: { maxPayload: 64 * 1024 } });
  await server.register(healthRoutes, { prefix: '/api/v1', getSystemHealth });
  await server.register(pairingRoutes, { prefix: '/api/v1', pairing });
  await server.register(aircraftRoutes, { prefix: '/api/v1', aircraftState, pairing });
  await server.register(mapRoutes, {
    prefix: '/api/v1',
    sources: resolveMapSources(config.mapTiles),
    pairing,
  });
  await server.register(websocketGateway, {
    getSystemHealth,
    aircraftState,
    pairing,
    eventBus,
    clock,
    scheduler,
  });
  const servesWebApp = await registerWebApp(server, config.webDist);

  server.addHook('onClose', async () => {
    aircraftState.dispose();
    await supervisor?.stop();
  });

  return { server, eventBus, pairing, supervisor, servesWebApp };
}
