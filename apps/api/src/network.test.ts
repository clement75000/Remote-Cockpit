import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  FakeAirspaceSource,
  FakeCrypto,
  FakeMemberSource,
  FakeMetarSource,
  FakeNetworkFeed,
  FakeSimBriefSource,
  InMemoryAirportCache,
  InMemoryChecklistSessionRepository,
  InMemoryDeviceRepository,
  InMemoryFlightPlanRepository,
  ManualClock,
  ManualScheduler,
  SAMPLE_CID,
  TestSimulatorProvider,
  sampleNetworkSnapshot,
} from '@remote-cockpit/application/testing';
import {
  metarResponseSchema,
  networkCoverageDtoSchema,
  networkMemberDtoSchema,
  networkStationsDtoSchema,
  networkStatusDtoSchema,
  networkTrafficDtoSchema,
  serverMessageSchema,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { loadConfig } from './config';
import { composeApp, type NetworkSources } from './composition-root';

const CODE = '444444';
const NOW = Date.UTC(2026, 10, 21, 19, 0);
let server: FastifyInstance | undefined;

async function start(
  network: NetworkSources | null = {
    feed: new FakeNetworkFeed(sampleNetworkSnapshot(NOW)),
    airspace: new FakeAirspaceSource(),
    members: new FakeMemberSource(),
  },
  metars: FakeMetarSource | null = new FakeMetarSource(
    new Map([['LFPG', 'LFPG 211830Z 09006KT 9999 SCT036 09/07 Q1016 NOSIG']]),
  ),
) {
  const config = loadConfig({ RC_LOG_LEVEL: 'silent', RC_WEB_DIST: join(tmpdir(), 'rc-no-web') });
  if (!config.ok) throw new Error('config');
  const clock = new ManualClock(NOW);
  const composed = await composeApp(config.value, {
    clock,
    scheduler: new ManualScheduler(clock),
    provider: new TestSimulatorProvider(),
    crypto: new FakeCrypto([CODE]),
    devices: new InMemoryDeviceRepository(),
    onPairingCode: () => undefined,
    airportSource: null,
    airportCache: new InMemoryAirportCache(),
    simBrief: new FakeSimBriefSource(),
    fmsReader: null,
    flightPlanRepository: new InMemoryFlightPlanRepository(),
    checklistRepository: new InMemoryChecklistSessionRepository(),
    network,
    metarSource: metars,
  });
  server = composed.server;
  await server.ready();
  const pairing = await server.inject({
    method: 'POST',
    url: '/api/v1/pairing',
    payload: { code: CODE, deviceName: 'Test tablet' },
  });
  const token = pairing.json<{ token: string }>().token;
  return { app: server, headers: { authorization: `Bearer ${token}` }, token };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('online network API', () => {
  it('requires pairing', async () => {
    const { app } = await start();
    for (const url of [
      '/api/v1/network',
      '/api/v1/network/controllers',
      '/api/v1/weather/metar?ids=LFPG',
    ])
      expect((await app.inject({ url })).statusCode).toBe(401);
  });

  it('reports the feed idle until asked, then fresh', async () => {
    const { app, headers } = await start();
    const idle = networkStatusDtoSchema.parse(
      (await app.inject({ url: '/api/v1/network', headers })).json(),
    );
    expect(idle.state).toBe('idle');
    await app.inject({ url: '/api/v1/network/controllers', headers });
    const ok = networkStatusDtoSchema.parse(
      (await app.inject({ url: '/api/v1/network', headers })).json(),
    );
    expect(ok).toMatchObject({
      state: 'ok',
      pilots: 2,
      controllers: 4,
      updatedAt: NOW,
      airspace: 'ready',
    });
  });

  it('serves controllers nearest first, with the sector overhead', async () => {
    const { app, headers } = await start();
    const response = await app.inject({
      url: '/api/v1/network/controllers?near=49.0,2.5',
      headers,
    });
    expect(response.statusCode).toBe(200);
    const stations = networkStationsDtoSchema.parse(response.json());
    expect(stations.airports[0]).toMatchObject({ icao: 'LFPG', name: 'Paris Charles de Gaulle' });
    expect(
      stations.airports[0]?.controllers.map((c) => [c.callsign, c.facility, c.frequency]),
    ).toEqual([
      ['LFPG_GND', 'GND', '121.805'],
      ['LFPG_TWR', 'TWR', '118.650'],
      ['LFPG_APP', 'APP', '121.150'],
    ]);
    expect(stations.airports[0]?.atis[0]).toMatchObject({ code: 'K', kind: 'combined' });
    expect(stations.enroute[0]).toMatchObject({ sectorName: 'Paris', overhead: true });
    expect(JSON.stringify(stations)).not.toContain('cid');
    const bad = await app.inject({ url: '/api/v1/network/controllers?near=north', headers });
    expect(bad.json()).toMatchObject({ status: 400, code: 'INVALID_POSITION' });
  });

  it('serves coverage and traffic', async () => {
    const { app, headers } = await start();
    const coverage = networkCoverageDtoSchema.parse(
      (await app.inject({ url: '/api/v1/network/coverage', headers })).json(),
    );
    expect(coverage.areas.map((a) => a.kind)).toEqual(['sector', 'approach']);
    expect(coverage.areas[0]?.rings[0]?.[0]).toEqual([0.5, 47.5]);
    const traffic = networkTrafficDtoSchema.parse(
      (
        await app.inject({
          url: '/api/v1/network/traffic?near=49.0097,2.5479&radiusNm=50',
          headers,
        })
      ).json(),
    );
    expect(traffic.targets.map((t) => [t.callsign, t.source])).toEqual([
      ['AFR1234', 'network'],
      ['BAW307', 'network'],
    ]);
    for (const url of ['/api/v1/network/traffic', '/api/v1/network/traffic?near=49,2&radiusNm=900'])
      expect((await app.inject({ url, headers })).statusCode).toBe(400);
  });

  it('tracks the pilot by CID', async () => {
    const { app, headers } = await start();
    const member = networkMemberDtoSchema.parse(
      (await app.inject({ url: `/api/v1/network/members/${String(SAMPLE_CID)}`, headers })).json(),
    );
    expect(member).toMatchObject({
      cid: SAMPLE_CID,
      status: 'flying',
      pilot: { callsign: 'AFR1234', flightPlan: { assignedSquawk: '4721', arrival: 'EGLL' } },
      profile: { pilotRating: 'PPL', pilotHours: 812.5 },
    });
    const offline: unknown = (
      await app.inject({ url: '/api/v1/network/members/42', headers })
    ).json();
    expect(networkMemberDtoSchema.parse(offline).status).toBe('offline');
    const invalid = await app.inject({ url: '/api/v1/network/members/abc', headers });
    expect(invalid.json()).toMatchObject({ status: 400, code: 'INVALID_CID' });
  });

  it('answers 503 when the feed is down, and when the network is disabled', async () => {
    const feed = new FakeNetworkFeed();
    feed.fail('VATSIM answered HTTP 503');
    const { app, headers } = await start({ feed, airspace: null, members: null });
    for (const url of [
      '/api/v1/network/controllers',
      '/api/v1/network/coverage',
      '/api/v1/network/traffic?near=49,2',
      '/api/v1/network/members/1',
    ]) {
      const response = await app.inject({ url, headers });
      expect(response.json()).toMatchObject({
        status: 503,
        code: 'NETWORK_UNAVAILABLE',
        detail: 'VATSIM answered HTTP 503',
      });
    }
    await server?.close();

    const disabled = await start(null, null);
    const status = networkStatusDtoSchema.parse(
      (await disabled.app.inject({ url: '/api/v1/network', headers: disabled.headers })).json(),
    );
    expect(status.state).toBe('disabled');
    const controllers = await disabled.app.inject({
      url: '/api/v1/network/controllers',
      headers: disabled.headers,
    });
    expect(controllers.json()).toMatchObject({ status: 503, code: 'NETWORK_DISABLED' });
    const metar = await disabled.app.inject({
      url: '/api/v1/weather/metar?ids=LFPG',
      headers: disabled.headers,
    });
    expect(metar.json()).toMatchObject({ status: 503, code: 'WEATHER_DISABLED' });
  });

  it('pushes the feed status on the network channel', async () => {
    const { app, headers, token } = await start();
    const ws = await app.injectWS('/ws');
    const messages: ServerMessage[] = [];
    ws.on('message', (raw: Buffer) => {
      messages.push(serverMessageSchema.parse(JSON.parse(raw.toString('utf8'))));
    });
    ws.send(JSON.stringify({ v: 1, kind: 'auth', token }));
    ws.send(JSON.stringify({ v: 1, kind: 'subscribe', channels: ['network'] }));
    await flush();
    const snapshot = messages.flatMap((m) =>
      m.kind === 'snapshot' && m.channel === 'network' ? [m.payload] : [],
    )[0];
    expect(networkStatusDtoSchema.parse(snapshot).state).toBe('idle');
    await app.inject({ url: '/api/v1/network/controllers', headers });
    await flush();
    const events = messages.flatMap((m) =>
      m.kind === 'event' && m.channel === 'network' ? [m.payload] : [],
    );
    expect(networkStatusDtoSchema.parse(events.at(-1))).toMatchObject({
      state: 'ok',
      updatedAt: NOW,
    });
    ws.terminate();
  });
});

describe('weather API', () => {
  it('serves decoded METARs and stations without one', async () => {
    const { app, headers } = await start();
    const response = await app.inject({ url: '/api/v1/weather/metar?ids=lfpg,ZZZZ', headers });
    const { reports } = metarResponseSchema.parse(response.json());
    expect(
      reports.map((r) => [r.station, r.metar?.qnhHpa ?? null, r.metar?.flightCategory ?? null]),
    ).toEqual([
      ['LFPG', 1016, 'VFR'],
      ['ZZZZ', null, null],
    ]);
  });

  it('validates the station list and reports an unavailable source', async () => {
    const metars = new FakeMetarSource();
    metars.failure = { kind: 'unavailable', reason: 'VATSIM unreachable' };
    const { app, headers } = await start(undefined, metars);
    for (const url of [
      '/api/v1/weather/metar',
      '/api/v1/weather/metar?ids=PARIS',
      `/api/v1/weather/metar?ids=${'LFPG,'.repeat(13)}`,
    ])
      expect((await app.inject({ url, headers })).json()).toMatchObject({
        status: 400,
        code: 'INVALID_STATION',
      });
    expect(
      (await app.inject({ url: '/api/v1/weather/metar?ids=LFPG', headers })).json(),
    ).toMatchObject({
      status: 503,
      code: 'WEATHER_UNAVAILABLE',
    });
  });
});
