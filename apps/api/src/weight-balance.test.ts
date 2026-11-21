import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  FakeCrypto,
  FakeSimBriefSource,
  InMemoryAirportCache,
  InMemoryChecklistSessionRepository,
  InMemoryDeviceRepository,
  InMemoryFlightPlanRepository,
  ManualClock,
  ManualScheduler,
  TestSimulatorProvider,
  sampleAircraftState,
  sampleCockpitState,
  sampleDetectedA32nxWithControls,
} from '@remote-cockpit/application/testing';
import { kilograms, knots, percentMac, timestamp, type AircraftLoad } from '@remote-cockpit/domain';
import {
  aircraftLoadDtoSchema,
  loadsheetDtoSchema,
  serverMessageSchema,
  submitCommandResponseSchema,
  systemsDtoSchema,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { loadConfig } from './config';
import { composeApp } from './composition-root';

const CODE = '333333';
let server: FastifyInstance | undefined;

async function start() {
  const config = loadConfig({ RC_LOG_LEVEL: 'silent', RC_WEB_DIST: join(tmpdir(), 'rc-no-web') });
  if (!config.ok) throw new Error('config');
  const clock = new ManualClock(1_000);
  const scheduler = new ManualScheduler(clock);
  const provider = new TestSimulatorProvider();
  const composed = await composeApp(config.value, {
    clock,
    scheduler,
    provider,
    crypto: new FakeCrypto([CODE]),
    devices: new InMemoryDeviceRepository(),
    onPairingCode: () => undefined,
    airportSource: null,
    airportCache: new InMemoryAirportCache(),
    simBrief: new FakeSimBriefSource(),
    fmsReader: null,
    flightPlanRepository: new InMemoryFlightPlanRepository(),
    checklistRepository: new InMemoryChecklistSessionRepository(),
  });
  server = composed.server;
  await server.ready();
  const pairing = await server.inject({
    method: 'POST',
    url: '/api/v1/pairing',
    payload: { code: CODE, deviceName: 'Test tablet' },
  });
  const token = pairing.json<{ token: string }>().token;
  return { app: server, provider, token, headers: { authorization: `Bearer ${token}` } };
}

const LOAD: AircraftLoad = {
  sampledAt: timestamp(2_000.4),
  passengers: [31, 36, 42, 41],
  passengerMass: kilograms(84),
  cargo: [1_660, 1_420, 1_235, 876].map(kilograms),
  fuel: kilograms(9_800),
  grossWeight: kilograms(70_091),
  zeroFuelCg: percentMac(27.4),
  grossWeightCg: percentMac(28.1),
};

async function connectA32nx(provider: TestSimulatorProvider) {
  await provider.connect();
  provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nxWithControls() });
  provider.emit({
    type: 'aircraft.stateSampled',
    state: sampleAircraftState({ position: { groundSpeed: knots(0) } }),
  });
  provider.emit({ type: 'aircraft.cockpitSampled', state: sampleCockpitState() });
}

const ENTRIES = {
  passengers: 150,
  passengerMass: 84,
  baggageMass: 20,
  freight: { forward: 1_000, aft: 1_191 },
  blockFuel: 9_800,
  taxiFuel: 200,
  tripFuel: 6_100,
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('weight & balance API', () => {
  it('computes the loadsheet of the entries for the detected aircraft', async () => {
    const { app, provider, headers } = await start();
    const noAircraft = await app.inject({
      method: 'POST',
      url: '/api/v1/weight-balance/compute',
      headers,
      payload: ENTRIES,
    });
    expect(noAircraft.statusCode).toBe(409);

    await connectA32nx(provider);
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/weight-balance/compute',
      headers,
      payload: ENTRIES,
    });
    expect(response.statusCode).toBe(200);
    const sheet = loadsheetDtoSchema.parse(response.json());
    expect(sheet).toMatchObject({
      aircraftType: 'FBW_A32NX',
      passengers: 150,
      plan: { passengers: [31, 36, 42, 41] },
      limitedBy: 'landing',
      violations: [],
    });
    expect(sheet.zeroFuel.weight).toBe(42_500 + 150 * 104 + 2_191);
  });

  it('reports the limits a loadsheet breaks, and refuses malformed or unknown ones', async () => {
    const { app, headers } = await start();
    const heavy = await app.inject({
      method: 'POST',
      url: '/api/v1/weight-balance/compute',
      headers,
      payload: { ...ENTRIES, aircraftType: 'FBW_A32NX', passengers: 174, blockFuel: 19_000 },
    });
    const sheet = loadsheetDtoSchema.parse(heavy.json());
    expect(sheet.violations.map((v) => v.kind)).toContain('overweight');
    expect(sheet.violations[0]?.message).toMatch(/exceeds/);

    const bad = await app.inject({
      method: 'POST',
      url: '/api/v1/weight-balance/compute',
      headers,
      payload: { ...ENTRIES, passengers: -1 },
    });
    expect(bad.statusCode).toBe(400);
    const unknown = await app.inject({
      method: 'POST',
      url: '/api/v1/weight-balance/compute',
      headers,
      payload: { ...ENTRIES, aircraftType: 'PMDG_737' },
    });
    expect(unknown.statusCode).toBe(404);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/weight-balance/compute',
          payload: ENTRIES,
        })
      ).statusCode,
    ).toBe(401);
  });

  it('serves what the aircraft carries, and the loadsheet targets with the systems', async () => {
    const { app, provider, headers } = await start();
    expect((await app.inject({ url: '/api/v1/aircraft/load', headers })).json()).toBeNull();
    await connectA32nx(provider);
    provider.emit({ type: 'aircraft.loadSampled', load: LOAD });
    const load = aircraftLoadDtoSchema.parse(
      (await app.inject({ url: '/api/v1/aircraft/load', headers })).json(),
    );
    expect(load).toMatchObject({ sampledAt: 2_000, zeroFuelWeight: 60_291, zeroFuelCg: 27.4 });
    const systems = systemsDtoSchema.parse(
      (await app.inject({ url: '/api/v1/aircraft/systems', headers })).json(),
    );
    expect(systems?.loading?.targetPassengers).toEqual([31, 36, 42, 41]);
  });

  it('streams the load and clears it on disconnect', async () => {
    const { app, provider, token } = await start();
    const ws = await app.injectWS('/ws');
    const messages: ServerMessage[] = [];
    ws.on('message', (raw: Buffer) => {
      messages.push(serverMessageSchema.parse(JSON.parse(raw.toString('utf8'))));
    });
    ws.send(JSON.stringify({ v: 1, kind: 'auth', token }));
    ws.send(JSON.stringify({ v: 1, kind: 'subscribe', channels: ['aircraft.load'] }));
    await flush();
    await connectA32nx(provider);
    provider.emit({ type: 'aircraft.loadSampled', load: LOAD });
    await flush();
    const payloads = messages.flatMap((m) =>
      (m.kind === 'event' || m.kind === 'snapshot') && m.channel === 'aircraft.load'
        ? [m.payload]
        : [],
    );
    expect(payloads[0]).toBeNull();
    expect(aircraftLoadDtoSchema.parse(payloads.at(-1))?.fuel).toBe(9_800);
    ws.terminate();
  });

  it('sends a loadsheet to the aircraft only once the guard is lifted', async () => {
    const { app, provider, headers } = await start();
    await connectA32nx(provider);
    const command = {
      type: 'loading.loadsheet',
      passengers: [30, 40, 48, 20],
      passengerMass: 90,
      baggageMass: 15,
      cargo: [2_000, 1_000, 900, 400],
      fuel: 15_000,
    };
    const refused = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command },
    });
    expect(refused.statusCode).toBe(422);
    expect(refused.json<{ code: string }>().code).toBe('GUARD_CONFIRMATION_REQUIRED');
    const sent = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command, guardConfirmed: true },
    });
    expect(sent.statusCode).toBe(202);
    expect(submitCommandResponseSchema.parse(sent.json()).status).toBe('pending');
    expect(provider.executed.at(-1)).toMatchObject({ type: 'loading.loadsheet', fuel: 15_000 });
  });
});
