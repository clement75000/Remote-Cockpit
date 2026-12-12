import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  FakeCrypto,
  FakeSimBriefSource,
  InMemoryAirportCache,
  InMemoryDeviceRepository,
  InMemoryChecklistSessionRepository,
  InMemoryFlightPlanRepository,
  ManualClock,
  ManualScheduler,
  TestSimulatorProvider,
  sampleAircraftState,
  sampleCockpitState,
  sampleDetectedA32nxWithControls,
} from '@remote-cockpit/application/testing';
import { feet, knots } from '@remote-cockpit/domain';
import {
  autoflightDtoSchema,
  commandExecutionDtoSchema,
  commandLogDtoSchema,
  serverMessageSchema,
  submitCommandResponseSchema,
  systemsDtoSchema,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { loadConfig } from './config';
import { composeApp } from './composition-root';

const CODE = '222222';
let server: FastifyInstance | undefined;

async function start(options: { readonly provider?: TestSimulatorProvider | null } = {}) {
  const config = loadConfig({ RC_LOG_LEVEL: 'silent', RC_WEB_DIST: join(tmpdir(), 'rc-no-web') });
  if (!config.ok) throw new Error('config');
  const clock = new ManualClock(1_000);
  const scheduler = new ManualScheduler(clock);
  const provider = options.provider === undefined ? new TestSimulatorProvider() : options.provider;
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
  const headers = { authorization: `Bearer ${token}` };
  return { app: server, clock, scheduler, provider, token, headers };
}

/** Connects an A32NX: detected, one position sample and one cockpit sample. */
async function connectA32nx(provider: TestSimulatorProvider, groundSpeed = 0) {
  await provider.connect();
  provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nxWithControls() });
  provider.emit({
    type: 'aircraft.stateSampled',
    state: sampleAircraftState({ position: { groundSpeed: knots(groundSpeed) } }),
  });
  provider.emit({ type: 'aircraft.cockpitSampled', state: sampleCockpitState() });
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('POST /api/v1/commands', () => {
  it('accepts a command as pending, then confirms it on read-back', async () => {
    const { app, provider, headers, scheduler } = await start();
    await connectA32nx(provider!);
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command: { type: 'fcu.setAltitude', altitude: 35_000 } },
    });
    expect(response.statusCode).toBe(202);
    const { commandId } = submitCommandResponseSchema.parse(response.json());
    expect(provider!.executed).toEqual([{ type: 'fcu.setAltitude', altitude: 35_000 }]);

    scheduler.advance(60);
    const base = sampleCockpitState();
    provider!.emit({
      type: 'aircraft.cockpitSampled',
      state: { ...base, autoflight: { ...base.autoflight, selectedAltitude: feet(35_000) } },
    });
    const status = await app.inject({ url: `/api/v1/commands/${commandId}`, headers });
    expect(commandExecutionDtoSchema.parse(status.json())).toMatchObject({
      status: 'confirmed',
      target: 'fcu.altitude',
      roundTripMs: 60,
    });
    const log = commandLogDtoSchema.parse(
      (await app.inject({ url: '/api/v1/commands', headers })).json(),
    );
    expect(log.latency).toEqual({ samples: 1, p50Ms: 60, p95Ms: 60, maxMs: 60 });
    expect(log.recent[0]?.id).toBe(commandId);
  });

  it('answers rule violations with 422 and the rule code', async () => {
    const { app, provider, headers } = await start();
    await connectA32nx(provider!);
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command: { type: 'fcu.setAltitude', altitude: 50_000 } },
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({
      code: 'FCU_ALT_OUT_OF_RANGE',
      detail: 'FCU altitude must be between 100 and 49000 ft in 100 ft steps.',
    });
  });

  it('carries the hold time of a travelling plan to the rules', async () => {
    const { app, provider, headers } = await start();
    await connectA32nx(provider!);
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command: { type: 'camera.travel', plan: 'interiorCuts', holdSec: 40 } },
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({
      code: 'TRAVEL_HOLD_OUT_OF_RANGE',
      detail: 'A shot holds 2 to 30 s.',
    });
  });

  it('requires the guard to be lifted for guarded commands', async () => {
    const { app, provider, headers } = await start();
    await connectA32nx(provider!, 20);
    const command = { type: 'ground.parkingBrake', on: true };
    const refused = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command },
    });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({ code: 'GUARD_CONFIRMATION_REQUIRED' });
    const confirmed = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command, guardConfirmed: true },
    });
    expect(confirmed.statusCode).toBe(202);
  });

  it('answers 409 while the simulator is not ready, 400 for malformed commands', async () => {
    const { app, headers } = await start();
    const notReady = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command: { type: 'apu.start' } },
    });
    expect(notReady.statusCode).toBe(409);
    expect(notReady.json()).toMatchObject({ code: 'NOT_CONNECTED' });
    for (const payload of [
      { command: { type: 'lvar.set', name: 'L:A32NX_ANYTHING', value: 1 } },
      { command: { type: 'fcu.setHeading', heading: 360 } },
      {},
    ]) {
      const bad = await app.inject({ method: 'POST', url: '/api/v1/commands', headers, payload });
      expect(bad.statusCode).toBe(400);
      expect(bad.json()).toMatchObject({ code: 'INVALID_COMMAND' });
    }
    const missing = await app.inject({ url: '/api/v1/commands/nope', headers });
    expect(missing.statusCode).toBe(404);
  });

  it('requires pairing', async () => {
    const { app } = await start();
    const response = await app.inject({ method: 'POST', url: '/api/v1/commands', payload: {} });
    expect(response.statusCode).toBe(401);
  });

  it('answers 503 without a simulator provider', async () => {
    const { app, headers } = await start({ provider: null });
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command: { type: 'apu.start' } },
    });
    expect(response.statusCode).toBe(503);
    const log = await app.inject({ url: '/api/v1/commands', headers });
    expect(commandLogDtoSchema.parse(log.json()).recent).toEqual([]);
  });
});

describe('flight deck read-back', () => {
  it('serves the autoflight and systems snapshots', async () => {
    const { app, provider, headers } = await start();
    expect((await app.inject({ url: '/api/v1/aircraft/autoflight', headers })).json()).toBeNull();
    await connectA32nx(provider!);
    const autoflight = autoflightDtoSchema.parse(
      (await app.inject({ url: '/api/v1/aircraft/autoflight', headers })).json(),
    );
    expect(autoflight).toMatchObject({ selectedAltitude: 5000, speedManaged: true });
    const systems = systemsDtoSchema.parse(
      (await app.inject({ url: '/api/v1/aircraft/systems', headers })).json(),
    );
    expect(systems?.radios.com1).toEqual({ active: 121_800, standby: 118_150 });
    expect(systems?.ground.parkingBrake).toBe(true);
  });

  it('streams cockpit read-back and the command lifecycle over the WebSocket', async () => {
    const { app, provider, token, headers, scheduler } = await start();
    const ws = await app.injectWS('/ws');
    const messages: ServerMessage[] = [];
    ws.on('message', (raw: Buffer) => {
      messages.push(serverMessageSchema.parse(JSON.parse(raw.toString('utf8'))));
    });
    ws.send(JSON.stringify({ v: 1, kind: 'auth', token }));
    ws.send(
      JSON.stringify({
        v: 1,
        kind: 'subscribe',
        channels: ['aircraft.autoflight', 'aircraft.systems', 'commands'],
      }),
    );
    await flush();
    expect(messages.filter((m) => m.kind === 'snapshot').map((m) => m.payload)).toEqual([
      null,
      null,
      { recent: [], latency: { samples: 0, p50Ms: null, p95Ms: null, maxMs: null } },
    ]);

    await connectA32nx(provider!);
    await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command: { type: 'apu.master', on: true } },
    });
    await flush();
    const events = (channel: string) =>
      messages.flatMap((m) => (m.kind === 'event' && m.channel === channel ? [m.payload] : []));
    expect(autoflightDtoSchema.parse(events('aircraft.autoflight').at(-1))).not.toBeNull();
    expect(systemsDtoSchema.parse(events('aircraft.systems').at(-1))?.apu.master).toBe(false);
    const log = commandLogDtoSchema.parse(events('commands').at(-1));
    expect(log.recent[0]).toMatchObject({ status: 'pending', target: 'apu.master' });

    await provider!.disconnect();
    scheduler.advance(250); // throttled channels deliver their latest value on the trailing edge
    await flush();
    expect(events('aircraft.autoflight').at(-1)).toBeNull();
    expect(events('aircraft.systems').at(-1)).toBeNull();
    expect(commandLogDtoSchema.parse(events('commands').at(-1)).recent[0]?.status).toBe('failed');
    ws.terminate();
  });
});
