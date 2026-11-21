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
  checklistSessionDtoSchema,
  checklistSetDtoSchema,
  serverMessageSchema,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { loadConfig } from './config';
import { composeApp } from './composition-root';

const CODE = '333333';
let server: FastifyInstance | undefined;

async function start(repository = new InMemoryChecklistSessionRepository()) {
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
    checklistRepository: repository,
  });
  server = composed.server;
  await server.ready();
  const pairing = await server.inject({
    method: 'POST',
    url: '/api/v1/pairing',
    payload: { code: CODE, deviceName: 'Test tablet' },
  });
  const headers = { authorization: `Bearer ${pairing.json<{ token: string }>().token}` };
  return { app: server, provider, headers, token: pairing.json<{ token: string }>().token };
}

const session = async (app: FastifyInstance, headers: Record<string, string>) =>
  checklistSessionDtoSchema.parse(
    (await app.inject({ url: '/api/v1/checklists/session', headers })).json(),
  );

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('checklists API', () => {
  it('requires pairing', async () => {
    const { app } = await start();
    expect((await app.inject({ url: '/api/v1/checklists' })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/v1/checklists/session' })).statusCode).toBe(401);
  });

  it('serves the 15 A320 normal checklists without their sensors', async () => {
    const { app, headers } = await start();
    const response = await app.inject({ url: '/api/v1/checklists', headers });
    const set = checklistSetDtoSchema.parse(response.json());
    expect(set.checklists).toHaveLength(15);
    const beforeStart = set.checklists.find((c) => c.id === 'before-start');
    expect(beforeStart?.items.find((i) => i.id === 'beacon')).toEqual({
      id: 'beacon',
      challenge: 'BEACON',
      response: 'ON',
      sensed: true,
    });
    expect(JSON.stringify(response.json())).not.toContain('cockpit.');
  });

  it('checks, skips, unchecks and resets items', async () => {
    const { app, headers } = await start();
    const put = (checklistId: string, itemId: string, status: string) =>
      app.inject({
        method: 'PUT',
        url: `/api/v1/checklists/session/${checklistId}/items/${itemId}`,
        headers,
        payload: { status },
      });
    expect((await put('taxi', 'brakes', 'checked')).statusCode).toBe(200);
    const skipped = checklistSessionDtoSchema.parse(
      (await put('taxi', 'to-config', 'skipped')).json(),
    );
    expect(skipped.progress.taxi).toEqual({ brakes: 'checked', 'to-config': 'skipped' });
    await put('taxi', 'brakes', 'pending');
    expect((await session(app, headers)).progress.taxi).toEqual({ 'to-config': 'skipped' });

    const reset = await app.inject({
      method: 'DELETE',
      url: '/api/v1/checklists/session/taxi',
      headers,
    });
    expect(checklistSessionDtoSchema.parse(reset.json()).progress).toEqual({});
  });

  it('refuses unknown checklists, unknown items and invalid statuses', async () => {
    const { app, headers } = await start();
    const put = (url: string, status: string) =>
      app.inject({ method: 'PUT', url, headers, payload: { status } });
    const unknownList = await put('/api/v1/checklists/session/nope/items/x', 'checked');
    expect(unknownList.statusCode).toBe(404);
    expect(unknownList.json()).toMatchObject({ code: 'CHECKLIST_NOT_FOUND' });
    const unknownItem = await put('/api/v1/checklists/session/taxi/items/nope', 'checked');
    expect(unknownItem.json()).toMatchObject({ code: 'CHECKLIST_ITEM_NOT_FOUND' });
    // Only the aircraft can sense an item.
    const sensed = await put('/api/v1/checklists/session/taxi/items/brakes', 'sensedComplete');
    expect(sensed.statusCode).toBe(400);
    const reset = await app.inject({
      method: 'DELETE',
      url: '/api/v1/checklists/session/nope',
      headers,
    });
    expect(reset.statusCode).toBe(404);
  });

  it('keeps the progress across a restart, and starts afresh for a new flight', async () => {
    const repository = new InMemoryChecklistSessionRepository();
    const first = await start(repository);
    await first.app.inject({
      method: 'PUT',
      url: '/api/v1/checklists/session/cold-and-dark/items/nav-logo',
      headers: first.headers,
      payload: { status: 'checked' },
    });
    const before = await session(first.app, first.headers);
    await first.app.close();

    const second = await start(repository);
    const after = await session(second.app, second.headers);
    expect(after.flightId).toBe(before.flightId);
    expect(after.progress['cold-and-dark']).toEqual({ 'nav-logo': 'checked' });

    const fresh = await second.app.inject({
      method: 'DELETE',
      url: '/api/v1/checklists/session',
      headers: second.headers,
    });
    const next = checklistSessionDtoSchema.parse(fresh.json());
    expect(next.flightId).not.toBe(before.flightId);
    expect(next.progress).toEqual({});
  });

  it('streams sensed items and the due checklist on the checklist channel', async () => {
    const { app, provider, token } = await start();
    const ws = await app.injectWS('/ws');
    const messages: ServerMessage[] = [];
    ws.on('message', (raw: Buffer) => {
      messages.push(serverMessageSchema.parse(JSON.parse(raw.toString('utf8'))));
    });
    ws.send(JSON.stringify({ v: 1, kind: 'auth', token }));
    ws.send(JSON.stringify({ v: 1, kind: 'subscribe', channels: ['checklist'] }));
    await flush();
    const snapshot = messages.find((m) => m.kind === 'snapshot');
    expect(checklistSessionDtoSchema.parse(snapshot?.payload)).toMatchObject({
      phase: null,
      due: 'cold-and-dark',
      progress: {},
    });

    await provider.connect();
    provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nxWithControls() });
    provider.emit({ type: 'aircraft.stateSampled', state: sampleAircraftState() });
    provider.emit({ type: 'aircraft.cockpitSampled', state: sampleCockpitState() });
    await flush();
    const latest = () =>
      checklistSessionDtoSchema.parse(
        messages
          .flatMap((m) => (m.kind === 'event' && m.channel === 'checklist' ? [m.payload] : []))
          .at(-1),
      );
    expect(latest().phase).toBe('preflight');
    expect(latest().progress['cold-and-dark']?.batteries).toBe('sensedComplete');

    provider.emit({
      type: 'aircraft.stateSampled',
      state: sampleAircraftState({ sampledAt: 1_000, position: { groundSpeed: knots(15) } }),
    });
    await flush();
    expect(latest()).toMatchObject({ phase: 'taxiOut', due: 'taxi' });
    ws.terminate();
  });
});
