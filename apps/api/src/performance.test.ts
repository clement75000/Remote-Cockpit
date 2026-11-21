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
import { knots } from '@remote-cockpit/domain';
import {
  SIMULATION_ONLY_LABEL,
  landingResultDtoSchema,
  takeoffResultDtoSchema,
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

async function connectA32nx(provider: TestSimulatorProvider) {
  await provider.connect();
  provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nxWithControls() });
  provider.emit({
    type: 'aircraft.stateSampled',
    state: sampleAircraftState({ position: { groundSpeed: knots(0) } }),
  });
  provider.emit({ type: 'aircraft.cockpitSampled', state: sampleCockpitState() });
}

const RUNWAY = { lengthM: 3_000, headingTrue: 90, elevationFt: 0, slopePercent: 0, condition: 6 };
const WEATHER = { windDirectionTrue: 90, windSpeedKt: 0, oatC: 15, qnhHpa: 1013 };
const TAKEOFF = { weightKg: 70_000, conf: '1+F', runway: RUNWAY, weather: WEATHER };
const LANDING = {
  weightKg: 64_000,
  conf: 'FULL',
  braking: 'MED',
  runway: RUNWAY,
  weather: WEATHER,
};

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('performance API', () => {
  it('computes the takeoff for the detected aircraft, labelled and with its inputs', async () => {
    const { app, provider, headers } = await start();
    const post = (payload: object) =>
      app.inject({ method: 'POST', url: '/api/v1/performance/takeoff', headers, payload });
    expect((await post(TAKEOFF)).statusCode).toBe(409);

    await connectA32nx(provider);
    const response = await post(TAKEOFF);
    expect(response.statusCode).toBe(200);
    const result = takeoffResultDtoSchema.parse(response.json());
    expect(result).toMatchObject({
      aircraftType: 'FBW_A32NX',
      label: SIMULATION_ONLY_LABEL,
      thrust: 'FLEX',
      possible: true,
      warnings: [],
      inputs: { weightKg: 70_000, antiIce: 'off', packs: true },
    });
    expect(result.v1Kt).toBeLessThanOrEqual(result.vrKt);
    expect(result.vrKt).toBeLessThan(result.v2Kt);
    expect(result.flexC).toBeGreaterThan(30);

    const short = takeoffResultDtoSchema.parse(
      (await post({ ...TAKEOFF, weightKg: 79_000, runway: { ...RUNWAY, lengthM: 1_500 } })).json(),
    );
    expect(short.possible).toBe(false);
    expect(short.flexC).toBeNull();
    expect(short.warnings[0]?.message).toMatch(/^Runway too short/);
  });

  it('computes the landing table and refuses malformed, unknown or unpaired requests', async () => {
    const { app, headers } = await start();
    const post = (payload: object, auth = true) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/performance/landing',
        ...(auth ? { headers } : {}),
        payload,
      });
    const response = await post({ ...LANDING, aircraftType: 'FBW_A32NX' });
    expect(response.statusCode).toBe(200);
    const result = landingResultDtoSchema.parse(response.json());
    expect(result.table).toHaveLength(6);
    expect(result.selected).toMatchObject({ conf: 'FULL', braking: 'MED', fits: true });
    expect(result.inputs.reversers).toBe(true);

    expect(
      (await post({ ...LANDING, braking: 'HIGH', aircraftType: 'FBW_A32NX' })).statusCode,
    ).toBe(400);
    expect((await post({ ...LANDING, aircraftType: 'PMDG_737' })).statusCode).toBe(404);
    expect((await post(LANDING, false)).statusCode).toBe(401);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/performance/takeoff',
          headers,
          payload: { ...TAKEOFF, weightKg: 1, aircraftType: 'FBW_A32NX' },
        })
      ).statusCode,
    ).toBe(400);
  });
});
