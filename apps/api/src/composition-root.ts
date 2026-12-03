import { randomUUID } from 'node:crypto';
import { platform, release } from 'node:os';
import { join } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import {
  AircraftStateService,
  AirportMapService,
  ChecklistService,
  CameraShortcutsService,
  CommandService,
  FlightPhaseService,
  FlightPlanService,
  OnlineNetworkService,
  TrafficService,
  WeatherService,
  VnavService,
  EventBus,
  PairingService,
  SimulatorSupervisor,
  createGetSystemHealth,
  createResolveTaxiRoute,
  type AirportCache,
  type ChecklistSessionRepository,
  type CameraShortcutsRepository,
  type FlightPlanRepository,
  type FmsFlightPlanReader,
  type SimBriefSource,
  type AirportDataSource,
  type AirspaceReferenceSource,
  type MetarSource,
  type NetworkFeedSource,
  type NetworkMemberSource,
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
  JsonFileCameraShortcutsRepository,
  JsonFileFlightPlanRepository,
  JsonFileDeviceRepository,
  MOCK_GROUND_SCENARIO,
  MOCK_SCENARIO,
  MockAirportDataSource,
  MockAirspaceSource,
  MockMemberSource,
  MockMetarSource,
  MockNetworkFeed,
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
import {
  VatsimFeedClient,
  VatsimMemberClient,
  VatsimMetarClient,
  VatspyAirspaceSource,
} from '@remote-cockpit/vatsim';
import type { AirportDataSetting, AppConfig, NetworkSetting, SimProviderSetting } from './config';
import { aircraftRoutes } from './http/aircraft.routes';
import { commandRoutes } from './http/commands.routes';
import { checklistRoutes } from './http/checklist.routes';
import { cameraRoutes } from './http/camera.routes';
import { airportRoutes } from './http/airport.routes';
import { flightPlanRoutes } from './http/flight-plan.routes';
import { taxiRoutes } from './http/taxi.routes';
import { networkRoutes } from './http/network.routes';
import { weatherRoutes } from './http/weather.routes';
import { vnavRoutes } from './http/vnav.routes';
import { weightBalanceRoutes } from './http/weight-balance.routes';
import { performanceRoutes } from './http/performance.routes';
import { postForm } from './http/outbound';
import { healthRoutes } from './http/health.routes';
import { diagnosticsRoutes } from './http/diagnostics.routes';
import { DiagnosticsRecorder, type RecorderLimits } from './diagnostics/diagnostics-recorder';
import { LogTee, type LogDestination } from './diagnostics/log-tee';
import { mapRoutes, resolveMapSources } from './http/map.routes';
import { pairingRoutes } from './http/pairing.routes';
import { registerWebApp } from './http/web-app';
import { API_COMMIT, API_VERSION } from './version';
import { websocketGateway } from './ws/gateway';
import { TelemetryHub } from './ws/telemetry-hub';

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
  readonly cameraShortcutsRepository?: CameraShortcutsRepository;
  /** Online network sources; `null` disables the network. */
  readonly network?: NetworkSources | null;
  readonly metarSource?: MetarSource | null;
  /** Where problem recordings and reports go; default `RC_DATA_DIR/recordings`. */
  readonly recordingsDir?: string;
  readonly recorderLimits?: RecorderLimits;
  /** Where log lines go; default stdout. */
  readonly logOutput?: LogDestination;
}

/** The sources behind the online network service (Phase 9). */
export interface NetworkSources {
  readonly feed: NetworkFeedSource;
  readonly airspace: AirspaceReferenceSource | null;
  readonly members: NetworkMemberSource | null;
}

export interface ComposedApp {
  readonly server: FastifyInstance;
  readonly eventBus: EventBus;
  readonly pairing: PairingService;
  /** `null` when `RC_SIM_PROVIDER=none`. Started by `main.ts`, not here, so tests stay in control. */
  readonly supervisor: SimulatorSupervisor | null;
  /** Started by `main.ts` (FMS link polling), like the supervisor. */
  readonly flightPlans: FlightPlanService;
  /** Started by `main.ts` (demand-driven feed polling); `null` with `RC_NETWORK=none`. */
  readonly network: OnlineNetworkService | null;
  readonly servesWebApp: boolean;
}

interface ProviderDeps {
  readonly config: AppConfig;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  /** Logs a warning; bound to the server logger once it exists. */
  readonly warn?: (details: object, message: string) => void;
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
      timeScale: config.mockTimeScale,
    }),
  simbridge: ({ config, clock, scheduler, warn }) =>
    new SimBridgeProvider({
      stateTransport: new SimConnectTransport({
        connector: new NodeSimConnectConnector(),
        clock,
        scheduler,
        traffic: { scheduler }, // AI and multiplayer traffic within 40 NM, every 2 s
        onRejectedSample: (changed) => {
          warn?.({ changed }, 'cockpit sample rejected: the app keeps the last good state');
        },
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

interface NetworkDeps extends ProviderDeps {
  readonly aircraftState: AircraftStateService;
}

/** Outbound requests name the software only, never the user (docs/architecture/14-security.md). */
const USER_AGENT = `remote-cockpit/${API_VERSION}`;

/** HTTP requests per minute from one LAN device; requests from this PC are not limited. */
export const RATE_LIMIT_PER_MINUTE = 1200;

/** One factory per `RC_NETWORK` value. */
const networkFactories: Readonly<
  Record<NetworkSetting, (deps: NetworkDeps) => NetworkSources | null>
> = {
  none: () => null,
  mock: ({ clock, aircraftState }) => ({
    feed: new MockNetworkFeed({
      now: () => clock.now(),
      // The mock pilot of CID 1000001 flies the simulated aircraft.
      ownAircraft: () => {
        const state = aircraftState.current();
        if (!state) return null;
        return {
          position: state.position.position,
          altitudeFt: state.position.altitudeMsl,
          groundSpeedKt: state.position.groundSpeed,
          headingTrue: state.position.heading,
          transponder: aircraftState.cockpit()?.radios.transponderCode ?? '2000',
        };
      },
    }),
    airspace: new MockAirspaceSource(),
    members: new MockMemberSource(() => clock.now()),
  }),
  vatsim: ({ config, clock }) => ({
    feed: new VatsimFeedClient({ url: config.vatsimUrls.data, userAgent: USER_AGENT }),
    airspace: new VatspyAirspaceSource({
      mapDataUrl: config.vatsimUrls.mapData,
      cacheFile: join(config.dataDir, 'vatsim', 'airspace.json'),
      now: () => clock.now(),
      userAgent: USER_AGENT,
      // The boundaries file is a few MB from GitHub releases.
      timeoutMs: 60_000,
    }),
    members: new VatsimMemberClient({ baseUrl: config.vatsimUrls.api, userAgent: USER_AGENT }),
  }),
};

/** One factory per `RC_WEATHER` value. */
const metarFactories: Readonly<Record<NetworkSetting, (deps: ProviderDeps) => MetarSource | null>> =
  {
    none: () => null,
    mock: ({ clock }) => new MockMetarSource(() => clock.now()),
    vatsim: ({ config }) =>
      new VatsimMetarClient({ url: config.vatsimUrls.metar, userAgent: USER_AGENT }),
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
  let warn: NonNullable<ProviderDeps['warn']> = () => undefined;
  const provider =
    overrides.provider === undefined
      ? providerFactories[config.simProvider]({
          config,
          clock,
          scheduler,
          warn: (details, message) => {
            warn(details, message);
          },
        })
      : overrides.provider;

  // Every log line goes to stdout and, while a problem recording runs, to it (ADR-0023).
  const logTee =
    config.logLevel === 'silent' ? null : new LogTee(overrides.logOutput ?? process.stdout);
  const server = Fastify({
    logger: logTee ? { level: config.logLevel, stream: logTee } : false,
  });
  warn = (details, message) => {
    server.log.warn(details, message);
  };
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
  // Camera views saved on cards, one set per aircraft and simulator (ADR-0021).
  const cameraShortcuts = new CameraShortcutsService({
    eventBus,
    aircraft: () => aircraftState.detectedAircraft(),
    simulatorVersion: () => provider?.status().simulatorVersion ?? null,
    repository:
      overrides.cameraShortcutsRepository ??
      new JsonFileCameraShortcutsRepository(join(config.dataDir, 'camera-shortcuts.json')),
    onPersistError: (error) => {
      server.log.warn({ err: error }, 'camera shortcuts persistence error');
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

  // Online network and live METARs (Phase 9, ADR-0016): read-only public data, shared by every
  // client; nothing is fetched until a client asks.
  const networkSources =
    overrides.network === undefined
      ? networkFactories[config.network]({ config, clock, scheduler, aircraftState })
      : overrides.network;
  const network = networkSources
    ? new OnlineNetworkService({
        ...networkSources,
        eventBus,
        clock,
        scheduler,
        onError: (error, what) => {
          server.log.warn({ error, what }, 'online network data unavailable');
        },
      })
    : null;
  const metarSource =
    overrides.metarSource === undefined
      ? metarFactories[config.weather]({ config, clock, scheduler })
      : overrides.metarSource;
  const weather = metarSource
    ? new WeatherService({
        source: metarSource,
        clock,
        onError: (error) => {
          server.log.warn({ error }, 'METAR source unavailable');
        },
      })
    : null;

  // After the flight plan service: VNAV follows its sequencing (ADR-0013).
  const vnav = new VnavService({ eventBus, flightPlans, aircraftState });

  const getSystemHealth = createGetSystemHealth({
    clock,
    startedAt: clock.now(),
    version: API_VERSION,
    commit: API_COMMIT,
    provider,
  });
  const hub = new TelemetryHub({
    flightPlans,
    traffic,
    vnav,
    commands,
    checklists,
    cameraShortcuts,
    network,
    getSystemHealth,
    aircraftState,
    eventBus,
    clock,
    scheduler,
  });
  const recorder = new DiagnosticsRecorder({
    recordingsDir: overrides.recordingsDir ?? join(config.dataDir, 'recordings'),
    clock,
    scheduler,
    observe: (send, minIntervalMs) => hub.observe(send, minIntervalMs),
    tapServerLog: (sink) => logTee?.attach(sink) ?? (() => undefined),
    setLogLevel: (level) => {
      const previous = server.log.level;
      if (logTee) server.log.level = level;
      return previous;
    },
    health: getSystemHealth,
    build: { version: API_VERSION, commit: API_COMMIT },
    os: `${platform()} ${release()}`,
    onError: (error, what) => {
      server.log.warn({ err: error, what }, 'problem recorder');
    },
    ...(overrides.recorderLimits ? { limits: overrides.recorderLimits } : {}),
  });

  await server.register(cors, { origin: [...config.webOrigins] });
  // Per device, over the LAN: generous enough that a few tablets polling at 1 Hz and loading the
  // app never reach it, low enough that one client can't flood the API. This PC is exempt: what
  // runs here already has full access (tests, Playwright, local tools).
  await server.register(rateLimit, {
    global: true,
    max: RATE_LIMIT_PER_MINUTE,
    timeWindow: 60_000,
    allowList: ['127.0.0.1', '::1', '::ffff:127.0.0.1'],
  });
  await server.register(websocket, { options: { maxPayload: 64 * 1024 } });
  await server.register(healthRoutes, { prefix: '/api/v1', getSystemHealth });
  await server.register(pairingRoutes, { prefix: '/api/v1', pairing });
  await server.register(aircraftRoutes, { prefix: '/api/v1', aircraftState, pairing });
  await server.register(commandRoutes, { prefix: '/api/v1', commands, pairing });
  await server.register(weightBalanceRoutes, { prefix: '/api/v1', aircraftState, pairing });
  await server.register(performanceRoutes, { prefix: '/api/v1', aircraftState, pairing });
  await server.register(mapRoutes, {
    prefix: '/api/v1',
    sources: resolveMapSources(config.mapTiles),
    pairing,
  });
  await server.register(airportRoutes, { prefix: '/api/v1', airports, pairing });
  await server.register(flightPlanRoutes, { prefix: '/api/v1', flightPlans, pairing });
  await server.register(vnavRoutes, { prefix: '/api/v1', vnav, pairing });
  await server.register(checklistRoutes, { prefix: '/api/v1', checklists, pairing });
  await server.register(cameraRoutes, { prefix: '/api/v1', cameraShortcuts, pairing });
  await server.register(networkRoutes, { prefix: '/api/v1', network, pairing });
  await server.register(weatherRoutes, { prefix: '/api/v1', weather, pairing });
  await server.register(taxiRoutes, {
    prefix: '/api/v1',
    resolveTaxiRoute: airports ? createResolveTaxiRoute({ airports }) : null,
    pairing,
  });
  await server.register(diagnosticsRoutes, { prefix: '/api/v1', recorder, pairing });
  await server.register(websocketGateway, { hub, pairing, clock, scheduler });
  const servesWebApp = await registerWebApp(server, config.webDist);

  server.addHook('onClose', async () => {
    await recorder.dispose();
    aircraftState.dispose();
    flightPlans.dispose();
    traffic.dispose();
    vnav.dispose();
    checklists.dispose();
    flightPhase.dispose();
    commands?.dispose();
    network?.dispose();
    await supervisor?.stop();
  });

  return { server, eventBus, pairing, supervisor, flightPlans, network, servesWebApp };
}
