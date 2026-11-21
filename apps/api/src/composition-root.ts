import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import {
  AircraftStateService,
  AirportMapService,
  ChecklistService,
  CommandService,
  FlightPhaseService,
  FlightPlanService,
  TrafficService,
  VnavService,
  EventBus,
  PairingService,
  SimulatorSupervisor,
  createGetSystemHealth,
  createResolveTaxiRoute,
  type AirportCache,
  type ChecklistSessionRepository,
  type FlightPlanRepository,
  type FmsFlightPlanReader,
  type SimBriefSource,
  type AirportDataSource,
  type Clock,
  type CryptoPort,
  type DeviceRepository,
  type ISimulatorProvider,
  type PairingCode,
  type Scheduler,
} from '@remote-cockpit/application';
import {
  A32nxFmsReader,
  JsonFileAirportCache,
  JsonFileChecklistSessionRepository,
  JsonFileFlightPlanRepository,
  JsonFileDeviceRepository,
  MOCK_GROUND_SCENARIO,
  MOCK_SCENARIO,
  MockAirportDataSource,
  MockSimulatorProvider,
  NodeCrypto,
  noAirportCache,
  parseMsfsPlanFile,
  SimBriefClient,
  systemClock,
  systemScheduler,
} from '@remote-cockpit/infrastructure';
import { A320_NORMAL_CHECKLISTS } from '@remote-cockpit/checklist';
import { OverpassAirportSource } from '@remote-cockpit/maps/providers';
import { SimBridgeClient, SimBridgeProvider } from '@remote-cockpit/simbridge';
import { NodeSimConnectConnector, SimConnectTransport } from '@remote-cockpit/simconnect';
import type { AirportDataSetting, AppConfig, SimProviderSetting } from './config';
import { aircraftRoutes } from './http/aircraft.routes';
import { commandRoutes } from './http/commands.routes';
import { checklistRoutes } from './http/checklist.routes';
import { airportRoutes } from './http/airport.routes';
import { flightPlanRoutes } from './http/flight-plan.routes';
import { taxiRoutes } from './http/taxi.routes';
import { vnavRoutes } from './http/vnav.routes';
import { postForm } from './http/outbound';
import { healthRoutes } from './http/health.routes';
import { mapRoutes, resolveMapSources } from './http/map.routes';
import { pairingRoutes } from './http/pairing.routes';
import { registerWebApp } from './http/web-app';
import { API_VERSION } from './version';
import { websocketGateway } from './ws/gateway';

export { API_VERSION } from './version';

/** Test seams. Anything not overridden is built from configuration. */
export interface CompositionOverrides {
  readonly clock?: Clock;
  readonly scheduler?: Scheduler;
  readonly provider?: ISimulatorProvider | null;
  readonly crypto?: CryptoPort;
  readonly devices?: DeviceRepository;
  readonly onPairingCode?: (code: PairingCode) => void;
  readonly airportSource?: AirportDataSource | null;
  readonly airportCache?: AirportCache;
  readonly simBrief?: SimBriefSource;
  readonly flightPlanRepository?: FlightPlanRepository;
  readonly fmsReader?: FmsFlightPlanReader | null;
  readonly checklistRepository?: ChecklistSessionRepository;
}

export interface ComposedApp {
  readonly server: FastifyInstance;
  readonly eventBus: EventBus;
  readonly pairing: PairingService;
  /** `null` when `RC_SIM_PROVIDER=none`. Started by `main.ts`, not here, so tests stay in control. */
  readonly supervisor: SimulatorSupervisor | null;
  /** Started by `main.ts` (FMS link polling), like the supervisor. */
  readonly flightPlans: FlightPlanService;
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
  mock: ({ config, clock, scheduler }) =>
    new MockSimulatorProvider({
      clock,
      scheduler,
      scenario: config.mockScenario === 'ground' ? MOCK_GROUND_SCENARIO : MOCK_SCENARIO,
    }),
  simbridge: ({ config, clock, scheduler }) =>
    new SimBridgeProvider({
      stateTransport: new SimConnectTransport({
        connector: new NodeSimConnectConnector(),
        clock,
        scheduler,
        traffic: { scheduler }, // AI and multiplayer traffic within 40 NM, every 2 s
      }),
      simBridge: new SimBridgeClient({ baseUrl: config.simBridgeUrl }),
      scheduler,
    }),
};

/** One factory per `RC_AIRPORT_DATA` value. */
const airportSourceFactories: Readonly<
  Record<AirportDataSetting, (deps: ProviderDeps) => AirportDataSource | null>
> = {
  none: () => null,
  mock: ({ clock }) => new MockAirportDataSource(() => clock.now()),
  overpass: ({ config, clock, scheduler }) =>
    new OverpassAirportSource({
      http: postForm,
      endpoints: config.overpassUrls,
      now: () => clock.now(),
      sleep: (ms) =>
        new Promise<void>((resolve) => {
          scheduler.setTimeout(resolve, ms);
        }),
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
  const traffic = new TrafficService(eventBus);
  // Procedural flight phase, then the checklists that follow it (Phase 8, ADR-0015).
  const flightPhase = new FlightPhaseService({ eventBus, aircraftState });
  const checklists = new ChecklistService({
    eventBus,
    clock,
    newId: () => randomUUID(),
    checklists: A320_NORMAL_CHECKLISTS,
    aircraftState,
    flightPhase,
    repository:
      overrides.checklistRepository ??
      new JsonFileChecklistSessionRepository(join(config.dataDir, 'checklist-session.json')),
    onPersistError: (error) => {
      server.log.warn({ err: error }, 'checklist persistence error');
    },
  });
  // Flight Deck commands with read-back (ADR-0007, ADR-0014).
  const commands = provider
    ? new CommandService({
        provider,
        aircraftState,
        eventBus,
        clock,
        scheduler,
        newId: () => randomUUID(),
      })
    : null;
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

  const airportSource =
    overrides.airportSource === undefined
      ? airportSourceFactories[config.airportData]({ config, clock, scheduler })
      : overrides.airportSource;
  const airports = airportSource
    ? new AirportMapService({
        source: airportSource,
        cache:
          overrides.airportCache ??
          (config.airportData === 'mock'
            ? noAirportCache
            : new JsonFileAirportCache(join(config.dataDir, 'airports'))),
        clock,
        onCacheError: (error) => {
          server.log.warn({ err: error }, 'airport cache error');
        },
      })
    : null;

  const flightPlans = new FlightPlanService({
    eventBus,
    clock,
    simBrief:
      overrides.simBrief ??
      new SimBriefClient({ baseUrl: config.simBriefUrl, now: () => clock.now() }),
    parsePlanFile: parseMsfsPlanFile,
    ...(airports
      ? { locateRunway: (icao: string, runway: string) => airports.runwayThreshold(icao, runway) }
      : {}),
    fms: (() => {
      const reader =
        overrides.fmsReader === undefined
          ? config.fmsLink
            ? new A32nxFmsReader({
                debuggerUrl: config.avionicsDebuggerUrl,
                now: () => clock.now(),
              })
            : null
          : overrides.fmsReader;
      return reader ? { reader, scheduler } : null;
    })(),
    repository:
      overrides.flightPlanRepository ??
      new JsonFileFlightPlanRepository(join(config.dataDir, 'flight-plan.json')),
    onPersistError: (error) => {
      server.log.warn({ err: error }, 'flight plan persistence error');
    },
  });

  // After the flight plan service: VNAV follows its sequencing (ADR-0013).
  const vnav = new VnavService({ eventBus, flightPlans, aircraftState });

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
  await server.register(commandRoutes, { prefix: '/api/v1', commands, pairing });
  await server.register(mapRoutes, {
    prefix: '/api/v1',
    sources: resolveMapSources(config.mapTiles),
    pairing,
  });
  await server.register(airportRoutes, { prefix: '/api/v1', airports, pairing });
  await server.register(flightPlanRoutes, { prefix: '/api/v1', flightPlans, pairing });
  await server.register(vnavRoutes, { prefix: '/api/v1', vnav, pairing });
  await server.register(checklistRoutes, { prefix: '/api/v1', checklists, pairing });
  await server.register(taxiRoutes, {
    prefix: '/api/v1',
    resolveTaxiRoute: airports ? createResolveTaxiRoute({ airports }) : null,
    pairing,
  });
  await server.register(websocketGateway, {
    flightPlans,
    traffic,
    vnav,
    commands,
    checklists,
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
    flightPlans.dispose();
    traffic.dispose();
    vnav.dispose();
    checklists.dispose();
    flightPhase.dispose();
    commands?.dispose();
    await supervisor?.stop();
  });

  return { server, eventBus, pairing, supervisor, flightPlans, servesWebApp };
}
