import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  FakeAirportDataSource,
  FakeCrypto,
  FakeSimBriefSource,
  InMemoryAirportCache,
  InMemoryChecklistSessionRepository,
  InMemoryFlightPlanRepository,
  InMemoryDeviceRepository,
  ManualClock,
  ManualScheduler,
  TestSimulatorProvider,
  sampleAircraftState,
  sampleAirportSourceData,
  sampleDetectedA32nx,
} from '@remote-cockpit/application/testing';
import { buildAirport } from '@remote-cockpit/maps';
import {
  airportDtoSchema,
  airportResponseSchema,
  healthResponseSchema,
  nearestAirportResponseSchema,
  taxiRouteDtoSchema,
  trafficDtoSchema,
  flightPlanProgressDtoSchema,
  flightPlanResponseSchema,
  taxiRouteResponseSchema,
  verticalProfileResponseSchema,
  vnavStatusDtoSchema,
  serverMessageSchema,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { loadConfig, type AppConfig } from './config';
import { composeApp, RATE_LIMIT_PER_MINUTE, type CompositionOverrides } from './composition-root';

const CODE = '111111';

const config = (env: Record<string, string> = {}): AppConfig => {
  const result = loadConfig({
    RC_LOG_LEVEL: 'silent',
    RC_WEB_DIST: join(tmpdir(), 'rc-no-web'),
    ...env,
  });
  if (!result.ok) throw new Error(result.error.issues.join('\n'));
  return result.value;
};

interface Harness {
  readonly app: FastifyInstance;
  readonly clock: ManualClock;
  readonly scheduler: ManualScheduler;
  readonly provider: TestSimulatorProvider;
}

let server: FastifyInstance | undefined;

async function start(
  overrides: CompositionOverrides = {},
  env: Record<string, string> = {},
): Promise<Harness> {
  const clock = new ManualClock(1_000);
  const scheduler = new ManualScheduler(clock);
  const provider = new TestSimulatorProvider();
  const composed = await composeApp(config(env), {
    clock,
    scheduler,
    provider,
    crypto: new FakeCrypto([CODE]),
    devices: new InMemoryDeviceRepository(),
    onPairingCode: () => undefined,
    // No outbound requests or files from tests unless a test opts in.
    airportSource: null,
    airportCache: new InMemoryAirportCache(),
    simBrief: new FakeSimBriefSource(),
    fmsReader: null,
    flightPlanRepository: new InMemoryFlightPlanRepository(),
    checklistRepository: new InMemoryChecklistSessionRepository(),
    ...overrides,
  });
  server = composed.server;
  await server.ready();
  return { app: server, clock, scheduler, provider };
}

async function pair(app: FastifyInstance): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/pairing',
    payload: { code: CODE, deviceName: 'Test tablet' },
  });
  expect(response.statusCode).toBe(200);
  return response.json<{ token: string }>().token;
}

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('config', () => {
  it('defaults to the SimBridge provider on localhost', () => {
    expect(config()).toMatchObject({
      host: '127.0.0.1',
      port: 4380,
      simProvider: 'simbridge',
      simBridgeUrl: 'http://127.0.0.1:8380',
      devPairingCode: null,
    });
  });

  it('parses a comma-separated origin list', () => {
    const result = loadConfig({ RC_WEB_ORIGIN: 'http://a.local:5173, http://b.local:5173' });
    expect(result.ok && result.value.webOrigins).toEqual([
      'http://a.local:5173',
      'http://b.local:5173',
    ]);
  });

  it('reports every invalid variable', () => {
    const result = loadConfig({
      RC_PORT: '99999',
      RC_SIM_PROVIDER: 'fsuipc',
      RC_DEV_PAIRING_CODE: 'abc',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.issues).toHaveLength(3);
  });
});

describe('map sources', () => {
  it('serve OpenStreetMap by default, to paired devices only', async () => {
    const { app } = await start();
    expect((await app.inject('/api/v1/map/sources')).statusCode).toBe(401);
    const token = await pair(app);
    const response = await app.inject({
      url: '/api/v1/map/sources',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.json()).toMatchObject({
      sources: [{ id: 'openstreetmap', attribution: '© OpenStreetMap contributors' }],
      terrain: {
        kind: 'raster-dem',
        encoding: 'terrarium',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        attribution: 'Terrain: Mapzen, USGS and others',
      },
    });
  });

  it('serve a custom tile server or none', async () => {
    const custom = await start(
      {},
      {
        RC_MAP_TILES: 'custom',
        RC_MAP_TILE_URL: 'http://192.168.1.10:8080/{z}/{x}/{y}.png',
        RC_MAP_ATTRIBUTION: '© Local tiles',
        RC_MAP_MAX_ZOOM: '16',
        RC_MAP_TERRAIN: 'custom',
        RC_MAP_TERRAIN_URL: 'http://192.168.1.10:8080/dem/{z}/{x}/{y}.png',
        RC_MAP_TERRAIN_ENCODING: 'mapbox',
        RC_MAP_TERRAIN_ATTRIBUTION: '© Local heights',
        RC_MAP_TERRAIN_MAX_ZOOM: '11',
      },
    );
    const token = await pair(custom.app);
    const headers = { authorization: `Bearer ${token}` };
    expect((await custom.app.inject({ url: '/api/v1/map/sources', headers })).json()).toEqual({
      sources: [
        {
          id: 'custom',
          name: 'Custom tiles',
          kind: 'raster',
          tiles: ['http://192.168.1.10:8080/{z}/{x}/{y}.png'],
          tileSize: 256,
          minZoom: 0,
          maxZoom: 16,
          attribution: '© Local tiles',
        },
      ],
      terrain: {
        id: 'custom-terrain',
        name: 'Custom terrain',
        kind: 'raster-dem',
        encoding: 'mapbox',
        tiles: ['http://192.168.1.10:8080/dem/{z}/{x}/{y}.png'],
        tileSize: 256,
        minZoom: 0,
        maxZoom: 11,
        attribution: '© Local heights',
      },
    });
    await custom.app.close();

    const none = await start({}, { RC_MAP_TILES: 'none', RC_MAP_TERRAIN: 'none' });
    const noneToken = await pair(none.app);
    const noneResponse = await none.app.inject({
      url: '/api/v1/map/sources',
      headers: { authorization: `Bearer ${noneToken}` },
    });
    expect(noneResponse.json()).toEqual({ sources: [], terrain: null });
  });

  it('offers public terrain by default only beside the public base map', () => {
    const url = 'http://192.168.1.10:8080/{z}/{x}/{y}.png';
    const terrainOf = (env: Record<string, string>) => {
      const config = loadConfig(env);
      return config.ok ? config.value.mapTerrain.kind : config.error;
    };
    expect(terrainOf({})).toBe('terrarium');
    expect(terrainOf({ RC_MAP_TILES: 'none' })).toBe('none');
    expect(terrainOf({ RC_MAP_TILES: 'custom', RC_MAP_TILE_URL: url })).toBe('none');
    expect(terrainOf({ RC_MAP_TILES: 'none', RC_MAP_TERRAIN: 'terrarium' })).toBe('terrarium');
    expect(terrainOf({ RC_MAP_TERRAIN: 'none' })).toBe('none');
  });

  it('rejects a custom tile configuration without a valid template', () => {
    const result = loadConfig({ RC_MAP_TILES: 'custom', RC_MAP_TILE_URL: 'tiles.png' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.issues[0]).toContain('RC_MAP_TILE_URL');
    for (const url of [undefined, 'dem.png', 'file:///dem/{z}/{x}/{y}.png']) {
      const terrain = loadConfig({ RC_MAP_TERRAIN: 'custom', RC_MAP_TERRAIN_URL: url });
      expect(terrain.ok).toBe(false);
      if (!terrain.ok) expect(terrain.error.issues[0]).toContain('RC_MAP_TERRAIN_URL');
    }
  });
});

describe('airport routes', () => {
  async function startWithAirports() {
    const source = new FakeAirportDataSource();
    source.airports.set('LFXX', sampleAirportSourceData('LFXX'));
    source.nearby.push({ icao: 'LFXX', name: 'LFXX Test', reference: { lat: 49.01, lon: 2.55 } });
    const harness = await start({ airportSource: source });
    const token = await pair(harness.app);
    const get = (url: string) =>
      harness.app.inject({ url, headers: { authorization: `Bearer ${token}` } });
    return { ...harness, source, get };
  }

  it('require pairing', async () => {
    const { app } = await start();
    expect((await app.inject('/api/v1/airports/LFXX')).statusCode).toBe(401);
    expect((await app.inject('/api/v1/airports/nearest?lat=1&lon=1')).statusCode).toBe(401);
  });

  it('serve the airport layout, validated by the shared contract', async () => {
    const { get } = await startWithAirports();
    const response = await get('/api/v1/airports/lfxx');
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-cache');
    const body = airportResponseSchema.parse(response.json());
    expect(body.stale).toBe(false);
    expect(body.airport.runways[0]?.ends.map((e) => e.designator)).toEqual(['09', '27']);
  });

  it('answer problems for bad codes, unknown airports and provider outages', async () => {
    const { get, source } = await startWithAirports();
    expect((await get('/api/v1/airports/LF')).json()).toMatchObject({
      status: 400,
      code: 'INVALID_ICAO',
    });
    expect((await get('/api/v1/airports/ZZZZ')).json()).toMatchObject({
      status: 404,
      code: 'AIRPORT_NOT_FOUND',
    });
    source.failure = { kind: 'unavailable', reason: 'Overpass busy (HTTP 504)' };
    const outage = await get('/api/v1/airports/LFYY');
    expect(outage.statusCode).toBe(503);
    expect(outage.json()).toMatchObject({
      code: 'AIRPORT_DATA_UNAVAILABLE',
      detail: 'Overpass busy (HTTP 504)',
    });
    source.failure = { kind: 'invalidData', reason: 'bad' };
    expect((await get('/api/v1/airports/LFYY')).statusCode).toBe(502);
  });

  it('find the nearest airport and validate the position', async () => {
    const { get } = await startWithAirports();
    const response = await get('/api/v1/airports/nearest?lat=49.0105&lon=2.55');
    const body = nearestAirportResponseSchema.parse(response.json());
    expect(body.airport).toMatchObject({ icao: 'LFXX', distanceM: 56 });
    for (const query of ['lat=91&lon=0', 'lat=abc&lon=0', 'lon=2']) {
      expect((await get(`/api/v1/airports/nearest?${query}`)).statusCode).toBe(400);
    }
  });

  it('report no airports when airport data is disabled', async () => {
    const { app } = await start();
    const token = await pair(app);
    const headers = { authorization: `Bearer ${token}` };
    expect((await app.inject({ url: '/api/v1/airports/LFXX', headers })).statusCode).toBe(404);
    const nearest = await app.inject({ url: '/api/v1/airports/nearest?lat=1&lon=1', headers });
    expect(nearest.json()).toEqual({ airport: null });
  });

  it('keep the domain model and the wire contract in sync', () => {
    expect(airportDtoSchema.safeParse(buildAirport(sampleAirportSourceData())).success).toBe(true);
  });

  it('select the airport data provider from configuration', () => {
    expect(config().airportData).toBe('overpass');
    expect(config({ RC_AIRPORT_DATA: 'mock' }).airportData).toBe('mock');
    expect(loadConfig({ RC_AIRPORT_DATA: 'navigraph' }).ok).toBe(false);
    expect(config().overpassUrls).toEqual(['https://overpass-api.de/api/interpreter']);
    expect(
      config({
        RC_OVERPASS_URL:
          'http://192.168.1.5/api/interpreter, https://overpass-api.de/api/interpreter',
      }).overpassUrls,
    ).toEqual(['http://192.168.1.5/api/interpreter', 'https://overpass-api.de/api/interpreter']);
    expect(loadConfig({ RC_OVERPASS_URL: 'not a url' }).ok).toBe(false);
    expect(config().mockScenario).toBe('flight');
    expect(config({ RC_MOCK_SCENARIO: 'ground' }).mockScenario).toBe('ground');
    expect(config().mockTimeScale).toBe(1);
    expect(config({ RC_MOCK_TIME_SCALE: '3' }).mockTimeScale).toBe(3);
    expect(loadConfig({ RC_MOCK_TIME_SCALE: '0.5' }).ok).toBe(false);
  });
});

describe('POST /api/v1/airports/:icao/taxi-route', () => {
  const from = { lat: 49.011, lon: 2.512 }; // on taxiway A of the sample airport

  async function startPaired(withAirports = true) {
    const source = new FakeAirportDataSource();
    source.airports.set('LFXX', sampleAirportSourceData('LFXX'));
    const harness = await start(withAirports ? { airportSource: source } : {});
    const token = await pair(harness.app);
    const post = (icao: string, payload: unknown) =>
      harness.app.inject({
        method: 'POST',
        url: `/api/v1/airports/${icao}/taxi-route`,
        headers: { authorization: `Bearer ${token}` },
        payload: payload as Record<string, unknown>,
      });
    return { ...harness, post };
  }

  it('requires pairing', async () => {
    const { app } = await start();
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/airports/LFXX/taxi-route',
      payload: { instruction: 'taxi via A hold short 09', from },
    });
    expect(response.statusCode).toBe(401);
  });

  it('resolves a clearance into a route matching the shared contract', async () => {
    const { post } = await startPaired();
    const response = await post('lfxx', { instruction: 'taxi via A hold short 09', from });
    expect(response.statusCode).toBe(200);
    const { route } = taxiRouteResponseSchema.parse(response.json());
    expect(route.readback).toBe('TAXI VIA A HOLD SHORT RWY 09');
    expect(route.limit.label).toBe('HOLD SHORT RWY 09');
  });

  it('answers problems a pilot can act on', async () => {
    const { post } = await startPaired();
    const problem = async (icao: string, payload: unknown) => {
      const response = await post(icao, payload);
      return { status: response.statusCode, ...response.json<{ code: string; detail?: string }>() };
    };
    expect(await problem('LF', { instruction: 'x', from })).toMatchObject({ code: 'INVALID_ICAO' });
    expect(await problem('LFXX', { instruction: '', from })).toMatchObject({
      status: 400,
      code: 'INVALID_REQUEST',
    });
    expect(await problem('LFXX', { instruction: 'taxi via A', from })).toMatchObject({
      status: 422,
      code: 'TAXI_INSTRUCTION_INVALID',
      detail: 'The clearance needs a limit: HOLD SHORT …, or TO a runway, holding point or stand.',
    });
    expect(await problem('LFXX', { instruction: 'taxi via Q hold short 09', from })).toMatchObject({
      status: 422,
      code: 'TAXI_ROUTE_NOT_FOUND',
      detail: 'Taxiway Q is not in the airport data.',
    });
    expect(await problem('ZZZZ', { instruction: 'taxi via A hold short 09', from })).toMatchObject({
      status: 404,
      code: 'AIRPORT_NOT_FOUND',
    });
  });

  it('reports no airport when airport data is disabled', async () => {
    const { post } = await startPaired(false);
    expect((await post('LFXX', { instruction: 'taxi via A hold short 09', from })).statusCode).toBe(
      404,
    );
  });

  it('keeps the domain route and the wire contract in sync', async () => {
    const { post } = await startPaired();
    const response = await post('LFXX', { instruction: 'taxi via A hold short 09', from });
    const body = response.json<{ route: unknown }>();
    expect(taxiRouteDtoSchema.safeParse(body.route).success).toBe(true);
  });
});

describe('flight plan routes', () => {
  async function startPaired() {
    const simBrief = new FakeSimBriefSource();
    const harness = await start({ simBrief });
    const token = await pair(harness.app);
    const headers = { authorization: `Bearer ${token}` };
    return { ...harness, simBrief, token, headers };
  }

  it('require pairing', async () => {
    const { app } = await start();
    expect((await app.inject('/api/v1/flight-plan')).statusCode).toBe(401);
  });

  it('import from SimBrief, serve the active plan and clear it', async () => {
    const { app, headers, simBrief } = await startPaired();
    expect((await app.inject({ url: '/api/v1/flight-plan', headers })).json()).toEqual({
      plan: null,
      fms: { status: 'disabled', detail: 'The live FMS link is turned off.' },
    });

    const imported = await app.inject({
      method: 'POST',
      url: '/api/v1/flight-plan/simbrief',
      headers,
      payload: { username: 'pilot_1' },
    });
    expect(imported.statusCode).toBe(200);
    const { plan } = flightPlanResponseSchema.parse(imported.json());
    expect(plan).toMatchObject({ id: 'plan-1', sid: 'SID1' });
    expect(simBrief.requests).toEqual([{ username: 'pilot_1' }]);
    const current = flightPlanResponseSchema.parse(
      (await app.inject({ url: '/api/v1/flight-plan', headers })).json(),
    );
    expect(current.plan?.id).toBe('plan-1');

    const cleared = await app.inject({ method: 'DELETE', url: '/api/v1/flight-plan', headers });
    expect(cleared.statusCode).toBe(204);
    expect((await app.inject({ url: '/api/v1/flight-plan', headers })).json()).toMatchObject({
      plan: null,
    });
  });

  it('answer problems for bad requests, unknown pilots, outages and bad files', async () => {
    const { app, headers, simBrief } = await startPaired();
    const post = (url: string, payload: Record<string, unknown>) =>
      app.inject({ method: 'POST', url, headers, payload });
    expect((await post('/api/v1/flight-plan/simbrief', { username: 'bad name!' })).statusCode).toBe(
      400,
    );
    simBrief.next = { ok: false, error: { kind: 'unknownPilot' } };
    expect((await post('/api/v1/flight-plan/simbrief', { userId: '42' })).json()).toMatchObject({
      status: 404,
      code: 'SIMBRIEF_PILOT_NOT_FOUND',
    });
    simBrief.next = { ok: false, error: { kind: 'unavailable', reason: 'SimBrief HTTP 503' } };
    expect((await post('/api/v1/flight-plan/simbrief', { userId: '42' })).json()).toMatchObject({
      status: 503,
      detail: 'SimBrief HTTP 503',
    });
    simBrief.next = { ok: false, error: { kind: 'invalidData', reason: 'x' } };
    expect((await post('/api/v1/flight-plan/simbrief', { userId: '42' })).statusCode).toBe(502);
    expect(
      (await post('/api/v1/flight-plan/plan-file', { content: '<html></html>' })).json(),
    ).toMatchObject({
      status: 422,
      code: 'PLAN_FILE_INVALID',
      detail: 'not an MSFS flight plan (.pln) file',
    });
    expect((await post('/api/v1/flight-plan/plan-file', {})).statusCode).toBe(400);
  });

  it('push plan changes and 1 Hz sequencing progress over the WebSocket', async () => {
    const { app, token, headers, provider, scheduler } = await startPaired();
    const inbox = new Inbox(await app.injectWS('/ws'));
    inbox.send({ v: 1, kind: 'auth', token });
    inbox.send({ v: 1, kind: 'subscribe', channels: ['flightPlan', 'flightPlan.progress'] });
    expect(
      await inbox.next((m) => m.kind === 'snapshot' && m.channel === 'flightPlan'),
    ).toMatchObject({
      payload: null,
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/flight-plan/simbrief',
      headers,
      payload: { username: 'p' },
    });
    await settle();
    expect(inbox.events('flightPlan').at(-1)).toMatchObject({ payload: { id: 'plan-1' } });

    await provider.connect();
    for (let i = 0; i < 5; i++)
      provider.emit({
        type: 'aircraft.stateSampled',
        state: sampleAircraftState({ sampledAt: 3_000 + i, position: { onGround: true } }),
      });
    scheduler.advance(1_000);
    await settle();
    const progress = inbox
      .events('flightPlan.progress')
      .map((e) => (e.kind === 'event' ? e.payload : null));
    const latest = flightPlanProgressDtoSchema.parse(progress.at(-1));
    expect(latest).toMatchObject({ planId: 'plan-1', activeLegIndex: 0, complete: false });
    // Throttled to 1 Hz: the plan change reset (null), then at most two samples in that second.
    expect(progress.length).toBeLessThanOrEqual(3);
    inbox.ws.terminate();
  });
});

describe('VNAV (vertical profile)', () => {
  async function startPaired() {
    const harness = await start({ simBrief: new FakeSimBriefSource() });
    const token = await pair(harness.app);
    const headers = { authorization: `Bearer ${token}` };
    return { ...harness, token, headers };
  }

  it('serves the computed profile of the active plan, or why there is none', async () => {
    const { app, headers } = await startPaired();
    expect((await app.inject('/api/v1/flight-plan/vertical-profile')).statusCode).toBe(401);
    const url = '/api/v1/flight-plan/vertical-profile';
    expect((await app.inject({ url, headers })).json()).toEqual({
      profile: null,
      unavailable: 'noPlan',
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/flight-plan/simbrief',
      headers,
      payload: { username: 'p' },
    });
    const body = verticalProfileResponseSchema.parse((await app.inject({ url, headers })).json());
    expect(body.unavailable).toBeNull();
    expect(body.profile).toMatchObject({ planId: 'plan-1', source: 'computed' });
  });

  it('pushes the profile and the status over the WebSocket', async () => {
    const { app, token, headers, provider, scheduler } = await startPaired();
    const inbox = new Inbox(await app.injectWS('/ws'));
    inbox.send({ v: 1, kind: 'auth', token });
    inbox.send({ v: 1, kind: 'subscribe', channels: ['vnav', 'vnav.status'] });
    expect(await inbox.next((m) => m.kind === 'snapshot' && m.channel === 'vnav')).toMatchObject({
      payload: null,
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/flight-plan/simbrief',
      headers,
      payload: { username: 'p' },
    });
    await settle();
    expect(inbox.events('vnav').at(-1)).toMatchObject({ payload: { planId: 'plan-1' } });

    await provider.connect();
    provider.emit({
      type: 'aircraft.stateSampled',
      state: sampleAircraftState({ sampledAt: 3_000, position: { onGround: true } }),
    });
    scheduler.advance(1_000);
    await settle();
    const statuses = inbox
      .events('vnav.status')
      .map((e) => (e.kind === 'event' ? e.payload : null));
    expect(vnavStatusDtoSchema.parse(statuses.at(-1))).toMatchObject({
      planId: 'plan-1',
      phase: 'preflight',
      advice: 'none',
    });
    inbox.ws.terminate();
  });
});

describe('rate limiting', () => {
  const burst = async (app: FastifyInstance, remoteAddress: string, count: number) => {
    let last = 0;
    for (let i = 0; i < count; i += 1)
      last = (await app.inject({ url: '/api/v1/health', remoteAddress })).statusCode;
    return last;
  };

  it('answers 429 once a LAN device goes over its limit per minute', async () => {
    const { app } = await start();
    expect(await burst(app, '192.168.1.20', RATE_LIMIT_PER_MINUTE)).toBe(200);
    expect(await burst(app, '192.168.1.20', 1)).toBe(429);
    // Another device has its own budget.
    expect(await burst(app, '192.168.1.21', 1)).toBe(200);
  });

  it('never limits this PC', async () => {
    const { app } = await start();
    expect(await burst(app, '127.0.0.1', RATE_LIMIT_PER_MINUTE + 1)).toBe(200);
  });
});

describe('GET /api/v1/health', () => {
  it('is public and reflects the provider state', async () => {
    const { app, provider } = await start();
    const before = healthResponseSchema.parse((await app.inject('/api/v1/health')).json());
    expect(before).toMatchObject({
      status: 'degraded',
      simulator: { provider: 'test', connection: 'disconnected' },
    });
    await provider.connect();
    const after = healthResponseSchema.parse((await app.inject('/api/v1/health')).json());
    expect(after.simulator.connection).toBe('connected');
  });

  it('reports no provider when none is configured', async () => {
    const { app } = await start({ provider: null });
    expect((await app.inject('/api/v1/health')).json()).toMatchObject({
      status: 'ok',
      simulator: { provider: 'none', transports: {}, simulatorVersion: null },
    });
  });

  it('allows the configured web origin via CORS', async () => {
    const { app } = await start();
    const response = await app.inject({
      url: '/api/v1/health',
      headers: { origin: 'http://localhost:5173' },
    });
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});

describe('pairing and authentication', () => {
  it('rejects malformed requests and wrong codes with problem details', async () => {
    const { app } = await start();
    const malformed = await app.inject({
      method: 'POST',
      url: '/api/v1/pairing',
      payload: { code: '12' },
    });
    expect(malformed.statusCode).toBe(400);
    expect(malformed.headers['content-type']).toContain('application/problem+json');

    const wrong = await app.inject({
      method: 'POST',
      url: '/api/v1/pairing',
      payload: { code: '999999', deviceName: 'iPad' },
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json()).toMatchObject({ code: 'INVALID_PAIRING_CODE', status: 401 });
  });

  it('reports expired codes', async () => {
    const { app, clock } = await start();
    clock.advance(11 * 60_000);
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/pairing',
      payload: { code: CODE, deviceName: 'iPad' },
    });
    expect(response.json()).toMatchObject({ code: 'EXPIRED_PAIRING_CODE' });
  });

  it('protects aircraft routes and accepts the issued token', async () => {
    const { app } = await start();
    expect((await app.inject('/api/v1/aircraft')).statusCode).toBe(401);
    const bogus = await app.inject({
      url: '/api/v1/aircraft',
      headers: { authorization: 'Bearer nope' },
    });
    expect(bogus.json()).toMatchObject({ code: 'UNPAIRED_DEVICE' });

    const token = await pair(app);
    const response = await app.inject({
      url: '/api/v1/aircraft',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toBeNull();
  });

  it('accepts a fixed development pairing code', async () => {
    const { app } = await start({}, { RC_DEV_PAIRING_CODE: '424242' });
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/pairing',
      payload: { code: '424242', deviceName: 'e2e' },
    });
    expect(response.statusCode).toBe(200);
  });
});

describe('aircraft routes', () => {
  it('return the detected aircraft and latest sample as DTOs', async () => {
    const { app, provider } = await start();
    const token = await pair(app);
    const headers = { authorization: `Bearer ${token}` };
    await provider.connect();
    provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nx() });
    provider.emit({
      type: 'aircraft.stateSampled',
      state: sampleAircraftState({ sampledAt: 1_500 }),
    });

    expect((await app.inject({ url: '/api/v1/aircraft', headers })).json()).toEqual({
      typeId: 'FBW_A32NX',
      title: 'FlyByWire A320neo (LEAP)',
      capabilities: ['autopilot', 'fcu', 'lighting', 'mcdu'],
    });
    expect((await app.inject({ url: '/api/v1/aircraft/state', headers })).json()).toMatchObject({
      sampledAt: 1_500,
      position: { lat: 49.0097, onGround: true, heading: 270 },
    });
  });
});

type InjectedSocket = Awaited<ReturnType<FastifyInstance['injectWS']>>;

/** Collects every message of a WebSocket so tests can await specific ones. */
class Inbox {
  private readonly messages: ServerMessage[] = [];
  private readonly received: ServerMessage[] = [];
  private waiters: (() => void)[] = [];
  closeCode: number | null = null;

  constructor(readonly ws: InjectedSocket) {
    ws.on('message', (data: Buffer) => {
      const message = serverMessageSchema.parse(JSON.parse(data.toString()));
      this.messages.push(message);
      this.received.push(message);
      this.wake();
    });
    ws.on('close', (code: number) => {
      this.closeCode = code;
      this.wake();
    });
  }

  send(message: unknown): void {
    this.ws.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  /** Waits for (and consumes) the next message matching the predicate. */
  async next(predicate: (m: ServerMessage) => boolean = () => true): Promise<ServerMessage> {
    for (;;) {
      const index = this.messages.findIndex(predicate);
      const found = index >= 0 ? this.messages.splice(index, 1)[0] : undefined;
      if (found) return found;
      if (this.closeCode !== null) throw new Error(`socket closed (${String(this.closeCode)})`);
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    }
  }

  async closed(): Promise<number> {
    while (this.closeCode === null) {
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    }
    return this.closeCode;
  }

  /** All events received so far for a channel (consumed or not). */
  events(channel: string): ServerMessage[] {
    return this.received.filter((m) => m.kind === 'event' && m.channel === channel);
  }

  private wake(): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const resolve of waiters) resolve();
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('WS /ws', () => {
  it('closes connections whose first message is not auth', async () => {
    const { app } = await start();
    const inbox = new Inbox(await app.injectWS('/ws'));
    inbox.send({ v: 1, kind: 'ping', id: 'x' });
    expect(await inbox.next()).toMatchObject({ kind: 'error', code: 'UNAUTHORIZED' });
    expect(await inbox.closed()).toBe(4401);
  });

  it('closes connections with unknown tokens or that never authenticate', async () => {
    const { app, scheduler } = await start();
    const unknown = new Inbox(await app.injectWS('/ws'));
    unknown.send({ v: 1, kind: 'auth', token: 'nope' });
    expect(await unknown.closed()).toBe(4401);

    const silent = new Inbox(await app.injectWS('/ws'));
    scheduler.advance(5_000);
    expect(await silent.closed()).toBe(4401);
  });

  it('rejects malformed JSON and invalid envelopes without closing', async () => {
    const { app } = await start();
    const inbox = new Inbox(await app.injectWS('/ws'));
    inbox.send('{not json');
    expect(await inbox.next()).toMatchObject({ kind: 'error', code: 'INVALID_JSON' });
    inbox.send({ v: 1, kind: 'subscribe', channels: ['lvars'] });
    expect(await inbox.next()).toMatchObject({ kind: 'error', code: 'INVALID_MESSAGE' });
    inbox.ws.terminate();
  });

  it('authenticates, sends snapshots, then streams throttled events', async () => {
    const { app, provider, scheduler } = await start();
    const token = await pair(app);
    const inbox = new Inbox(await app.injectWS('/ws'));
    inbox.send({ v: 1, kind: 'auth', token });
    inbox.send({
      v: 1,
      kind: 'subscribe',
      channels: ['simulator.connection', 'aircraft.identity', 'aircraft.position'],
    });

    expect(await inbox.next()).toMatchObject({ kind: 'ready' });
    expect(await inbox.next()).toMatchObject({
      kind: 'snapshot',
      channel: 'simulator.connection',
      payload: { provider: 'test', connection: 'disconnected' },
    });
    expect(await inbox.next()).toMatchObject({
      kind: 'snapshot',
      channel: 'aircraft.identity',
      payload: null,
    });
    expect(await inbox.next()).toMatchObject({
      kind: 'snapshot',
      channel: 'aircraft.position',
      payload: null,
    });

    await provider.connect();
    provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nx() });
    for (let i = 0; i < 3; i++) {
      provider.emit({
        type: 'aircraft.stateSampled',
        state: sampleAircraftState({ sampledAt: 2_000 + i }),
      });
    }
    await settle();
    expect(inbox.events('aircraft.identity')).toHaveLength(1);
    expect(inbox.events('aircraft.position')).toHaveLength(1); // throttled to 5 Hz

    scheduler.advance(200); // trailing edge delivers the latest sample
    await settle();
    const positions = inbox.events('aircraft.position');
    expect(positions).toHaveLength(2);
    expect(positions[1]).toMatchObject({ seq: 1, payload: { sampledAt: 2_002 } });

    inbox.send({ v: 1, kind: 'ping', id: 'p1' });
    expect(await inbox.next((m) => m.kind === 'pong')).toEqual({ v: 1, kind: 'pong', id: 'p1' });
    inbox.ws.terminate();
  });

  it('streams the traffic picture at 1 Hz and clears it on disconnect', async () => {
    const { app, provider, scheduler } = await start();
    const token = await pair(app);
    const inbox = new Inbox(await app.injectWS('/ws'));
    inbox.send({ v: 1, kind: 'auth', token });
    inbox.send({ v: 1, kind: 'subscribe', channels: ['traffic'] });
    expect(await inbox.next((m) => m.kind === 'snapshot')).toMatchObject({
      channel: 'traffic',
      payload: [],
    });
    await provider.connect();
    const target = {
      id: 'sim-7',
      callsign: 'AFR1234',
      aircraftType: 'A320',
      position: { lat: 49.1, lon: 2.6 },
      altitudeFt: 6000,
      headingTrue: 270,
      groundSpeedKt: 210,
      verticalSpeedFpm: -800,
      onGround: false,
      source: 'simulator' as const,
    };
    provider.emit({ type: 'traffic.updated', targets: [target] });
    provider.emit({ type: 'traffic.updated', targets: [target, { ...target, id: 'sim-8' }] });
    await settle();
    scheduler.advance(1_000);
    await settle();
    const latest = inbox.events('traffic').at(-1);
    expect(trafficDtoSchema.parse(latest?.kind === 'event' ? latest.payload : null)).toHaveLength(
      2,
    );
    await provider.disconnect();
    scheduler.advance(1_000);
    await settle();
    const last = inbox.events('traffic').at(-1);
    expect(last?.kind === 'event' ? last.payload : null).toEqual([]);
    inbox.ws.terminate();
  });

  it('clears aircraft channels when the simulator disconnects', async () => {
    const { app, provider } = await start();
    const token = await pair(app);
    const inbox = new Inbox(await app.injectWS('/ws'));
    inbox.send({ v: 1, kind: 'auth', token });
    inbox.send({ v: 1, kind: 'subscribe', channels: ['aircraft.identity'] });
    await inbox.next((m) => m.kind === 'snapshot');
    await provider.connect();
    provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nx() });
    await provider.disconnect();
    await settle();
    const identities = inbox.events('aircraft.identity');
    expect(identities.at(-1)).toMatchObject({ payload: null });
    inbox.ws.terminate();
  });
});

describe('web app hosting', () => {
  let dist: string | undefined;
  afterEach(async () => {
    if (dist) await rm(dist, { recursive: true, force: true });
  });

  it('serves the built SPA with client-side route fallback, but not for API paths', async () => {
    dist = await mkdtemp(join(tmpdir(), 'rc-web-'));
    await writeFile(join(dist, 'index.html'), '<!doctype html><title>RC</title>', 'utf8');
    const { app } = await start({}, { RC_WEB_DIST: dist });

    expect((await app.inject('/')).body).toContain('<title>RC</title>');
    expect((await app.inject('/navigation/map')).body).toContain('<title>RC</title>');
    const api = await app.inject('/api/v1/unknown');
    expect(api.statusCode).toBe(404);
    expect(api.json()).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('answers 404 problems when no build is present', async () => {
    const { app } = await start();
    expect((await app.inject('/')).json()).toMatchObject({ status: 404 });
  });
});
