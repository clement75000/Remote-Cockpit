import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  FakeCrypto,
  FakeSimBriefSource,
  InMemoryAirportCache,
  InMemoryCameraShortcutsRepository,
  InMemoryDeviceRepository,
  InMemoryFlightPlanRepository,
  ManualClock,
  ManualScheduler,
  TestSimulatorProvider,
  sampleDetectedA32nxWithControls,
} from '@remote-cockpit/application/testing';
import { cameraShortcutsDtoSchema } from '@remote-cockpit/shared';
import { loadConfig } from './config';
import { composeApp } from './composition-root';

const CODE = '444444';
let server: FastifyInstance | undefined;

async function start(repository = new InMemoryCameraShortcutsRepository()) {
  const config = loadConfig({ RC_LOG_LEVEL: 'silent', RC_WEB_DIST: join(tmpdir(), 'rc-no-web') });
  if (!config.ok) throw new Error('config');
  const clock = new ManualClock(1_000);
  const provider = new TestSimulatorProvider();
  const composed = await composeApp(config.value, {
    clock,
    scheduler: new ManualScheduler(clock),
    provider,
    crypto: new FakeCrypto([CODE]),
    devices: new InMemoryDeviceRepository(),
    onPairingCode: () => undefined,
    airportSource: null,
    airportCache: new InMemoryAirportCache(),
    simBrief: new FakeSimBriefSource(),
    fmsReader: null,
    flightPlanRepository: new InMemoryFlightPlanRepository(),
    cameraShortcutsRepository: repository,
  });
  server = composed.server;
  await server.ready();
  const pairing = await server.inject({
    method: 'POST',
    url: '/api/v1/pairing',
    payload: { code: CODE, deviceName: 'Test tablet' },
  });
  const headers = { authorization: `Bearer ${pairing.json<{ token: string }>().token}` };
  return { app: server, provider, headers };
}

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('camera shortcuts API', () => {
  it('saves card views in the set of the aircraft flown now', async () => {
    const repository = new InMemoryCameraShortcutsRepository({
      'FBW_A32NX@unknown': { 'eng-title': ['mode:drone'] },
    });
    const { app, provider, headers } = await start(repository);
    const get = async () =>
      cameraShortcutsDtoSchema.parse(
        (await app.inject({ url: '/api/v1/camera/shortcuts', headers })).json(),
      );
    expect(await get()).toEqual({ aircraft: null, byCard: {} });
    const refused = await app.inject({
      method: 'PUT',
      url: '/api/v1/camera/shortcuts/fcu-page',
      headers,
      payload: { views: ['instrument:2'] },
    });
    expect(refused.statusCode).toBe(409);

    await provider.connect();
    provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nxWithControls() });
    expect(await get()).toEqual({
      aircraft: 'FBW_A32NX@unknown',
      byCard: { 'eng-title': ['mode:drone'] },
    });
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/v1/camera/shortcuts/fcu-page',
      headers,
      payload: { views: ['instrument:2', 'pilot:2'] },
    });
    expect(saved.statusCode).toBe(200);
    expect(cameraShortcutsDtoSchema.parse(saved.json()).byCard).toEqual({
      'eng-title': ['mode:drone'],
      'fcu-page': ['instrument:2', 'pilot:2'],
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(repository.stored['FBW_A32NX@unknown']?.['fcu-page']).toEqual([
      'instrument:2',
      'pilot:2',
    ]);
  });

  it('refuses invalid views and unpaired devices', async () => {
    const { app, headers } = await start();
    for (const payload of [{ views: ['warp:1'] }, { views: Array(7).fill('pilot:1') }, {}]) {
      const response = await app.inject({
        method: 'PUT',
        url: '/api/v1/camera/shortcuts/fcu-page',
        headers,
        payload,
      });
      expect(response.statusCode).toBe(400);
    }
    const badCard = await app.inject({
      method: 'PUT',
      url: '/api/v1/camera/shortcuts/bad%20card',
      headers,
      payload: { views: [] },
    });
    expect(badCard.statusCode).toBe(400);
    expect((await app.inject({ url: '/api/v1/camera/shortcuts' })).statusCode).toBe(401);
  });
});
