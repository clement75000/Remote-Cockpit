import { mkdtemp, readdir, rm } from 'node:fs/promises';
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
import {
  recordingStatusSchema,
  reportListSchema,
  reportSchema,
  type ClientEvent,
} from '@remote-cockpit/shared';
import { loadConfig } from './config';
import { composeApp, type CompositionOverrides } from './composition-root';
import { readZip } from './diagnostics/read-zip';

const CODE = '333333';
let server: FastifyInstance | undefined;
let dir: string | undefined;

async function start(overrides: Partial<CompositionOverrides> = {}, logLevel = 'silent') {
  const config = loadConfig({ RC_LOG_LEVEL: logLevel, RC_WEB_DIST: join(tmpdir(), 'rc-no-web') });
  if (!config.ok) throw new Error('config');
  dir = await mkdtemp(join(tmpdir(), 'rc-recordings-'));
  const clock = new ManualClock(Date.UTC(2026, 11, 3, 10, 0, 0));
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
    recordingsDir: dir,
    logOutput: { write: () => undefined },
    ...overrides,
  });
  server = composed.server;
  await server.ready();
  const pairing = await server.inject({
    method: 'POST',
    url: '/api/v1/pairing',
    payload: { code: CODE, deviceName: 'Pilot tablet' },
  });
  const token = pairing.json<{ token: string }>().token;
  const headers = { authorization: `Bearer ${token}` };
  return { app: server, clock, scheduler, provider, headers, dir };
}

async function connectA32nx(provider: TestSimulatorProvider) {
  await provider.connect();
  provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nxWithControls() });
  provider.emit({ type: 'aircraft.stateSampled', state: sampleAircraftState() });
  provider.emit({ type: 'aircraft.cockpitSampled', state: sampleCockpitState() });
}

const click = (t: string, label: string): ClientEvent => ({
  t,
  type: 'click',
  label,
  role: 'button',
  route: '/flight-deck',
});

afterEach(async () => {
  await server?.close();
  server = undefined;
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = undefined;
});

describe('/api/v1/diagnostics', () => {
  it('requires a paired device', async () => {
    const { app } = await start();
    const response = await app.inject({ method: 'POST', url: '/api/v1/diagnostics/recording' });
    expect(response.statusCode).toBe(401);
  });

  it('records a session and closes it into a report with a zip', async () => {
    const { app, headers, provider, clock } = await start();
    await connectA32nx(provider);
    const idle = recordingStatusSchema.parse(
      (await app.inject({ url: '/api/v1/diagnostics/recording', headers })).json(),
    );
    expect(idle.state).toBe('idle');

    const started = recordingStatusSchema.parse(
      (await app.inject({ method: 'POST', url: '/api/v1/diagnostics/recording', headers })).json(),
    );
    expect(started).toMatchObject({ state: 'recording', startedBy: 'Pilot tablet' });
    const again = recordingStatusSchema.parse(
      (await app.inject({ method: 'POST', url: '/api/v1/diagnostics/recording', headers })).json(),
    );
    expect(again.id).toBe(started.id);

    clock.advance(2_000);
    // The tablet's clock is 1 h late: its taps are shifted onto the server's time.
    const tabletNow = new Date(clock.now() - 3_600_000).toISOString();
    const events = await app.inject({
      method: 'POST',
      url: '/api/v1/diagnostics/recording/events',
      headers,
      payload: { sentAt: tabletNow, events: [click(tabletNow, 'AP1')] },
    });
    expect(events.statusCode).toBe(204);
    const command = await app.inject({
      method: 'POST',
      url: '/api/v1/commands',
      headers,
      payload: { command: { type: 'fcu.setAltitude', altitude: 35_000 } },
    });
    expect(command.statusCode).toBe(202);
    const note = await app.inject({
      method: 'POST',
      url: '/api/v1/diagnostics/recording/notes',
      headers,
      payload: { text: 'AP1 did nothing' },
    });
    expect(note.statusCode).toBe(204);

    clock.advance(1_000);
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/diagnostics/reports',
      headers,
      payload: { description: 'AP1 does not engage', expected: 'AP1 engages' },
    });
    expect(created.statusCode).toBe(201);
    const report = reportSchema.parse(created.json());
    expect(report).toMatchObject({
      id: started.id,
      kind: 'recording',
      description: 'AP1 does not engage',
      expected: 'AP1 engages',
      reportedBy: 'Pilot tablet',
      digest: { durationSeconds: 3, notes: 1, client: { taps: 1 }, commands: { total: 1 } },
    });

    const status = recordingStatusSchema.parse(
      (await app.inject({ url: '/api/v1/diagnostics/recording', headers })).json(),
    );
    expect(status.state).toBe('idle');

    const archive = await app.inject({
      url: `/api/v1/diagnostics/reports/${report.id}/archive`,
      headers,
    });
    expect(archive.statusCode).toBe(200);
    expect(archive.headers['content-type']).toBe('application/zip');
    const files = readZip(archive.rawPayload);
    const name = (file: string) => `${report.id}/${file}`;
    expect([...files.keys()].sort()).toEqual(
      [
        'api.log',
        'commands.jsonl',
        'notes.jsonl',
        'report.json',
        'session.json',
        'ui.jsonl',
        'ws.jsonl',
      ].map(name),
    );
    expect(files.get(name('commands.jsonl'))).toContain('fcu.setAltitude');
    const tap = JSON.parse(files.get(name('ui.jsonl')) ?? '{}') as unknown;
    expect(tap).toMatchObject({
      type: 'click',
      label: 'AP1',
      device: 'Pilot tablet',
      t: new Date(Date.UTC(2026, 11, 3, 10, 0, 2)).toISOString(),
    });
    expect(files.get(name('notes.jsonl'))).toContain('AP1 did nothing');
    expect(files.get(name('ws.jsonl'))).toContain('"channel":"aircraft.identity"');
    expect(JSON.parse(files.get(name('session.json')) ?? '{}')).toMatchObject({
      mode: 'in-app',
      gitCommit: 'dev',
      devices: ['Pilot tablet'],
    });

    const list = reportListSchema.parse(
      (await app.inject({ url: '/api/v1/diagnostics/reports', headers })).json(),
    );
    expect(list.reports.map((r) => r.id)).toEqual([report.id]);
  });

  it('refuses client events and notes when nothing records', async () => {
    const { app, headers } = await start();
    const events = await app.inject({
      method: 'POST',
      url: '/api/v1/diagnostics/recording/events',
      headers,
      payload: { sentAt: new Date().toISOString(), events: [click(new Date().toISOString(), 'x')] },
    });
    expect(events.statusCode).toBe(409);
    const note = await app.inject({
      method: 'POST',
      url: '/api/v1/diagnostics/recording/notes',
      headers,
      payload: { text: 'x' },
    });
    expect(note.statusCode).toBe(409);
  });

  it('makes a snapshot report without a recording, with the reporter recent errors', async () => {
    const { app, headers } = await start();
    const error: ClientEvent = {
      t: new Date().toISOString(),
      type: 'error',
      source: 'react',
      message: 'Cannot read properties of undefined',
      route: '/navigation',
    };
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/diagnostics/reports',
      headers,
      payload: { description: 'The map page crashed', recentErrors: [error] },
    });
    const report = reportSchema.parse(created.json());
    expect(report.kind).toBe('snapshot');
    expect(report.digest.client.errors).toBe(1);
    expect(report.digest.clientErrors).toEqual(['Cannot read properties of undefined']);
    const files = readZip(
      (await app.inject({ url: `/api/v1/diagnostics/reports/${report.id}/archive`, headers }))
        .rawPayload,
    );
    expect(files.get(`${report.id}/ws.jsonl`)).toContain('"kind":"snapshot"');
  });

  it('stops on its own at the time limit and still makes a report', async () => {
    const { app, headers, scheduler } = await start({
      recorderLimits: { maxDurationMs: 60_000, maxBytes: 10_000_000, keepReports: 5 },
    });
    await app.inject({ method: 'POST', url: '/api/v1/diagnostics/recording', headers });
    scheduler.advance(60_000);
    const status = recordingStatusSchema.parse(
      (await app.inject({ url: '/api/v1/diagnostics/recording', headers })).json(),
    );
    expect(status).toMatchObject({
      state: 'stopped',
      stoppedReason: 'duration',
      elapsedSeconds: 60,
    });
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/diagnostics/reports',
      headers,
      payload: { description: 'long flight' },
    });
    expect(reportSchema.parse(created.json()).digest.durationSeconds).toBe(60);
  });

  it('discards a recording and its files', async () => {
    const { app, headers, dir: recordings } = await start();
    await app.inject({ method: 'POST', url: '/api/v1/diagnostics/recording', headers });
    expect(await readdir(recordings)).toHaveLength(1);
    const discarded = await app.inject({
      method: 'DELETE',
      url: '/api/v1/diagnostics/recording',
      headers,
    });
    expect(discarded.statusCode).toBe(204);
    expect(await readdir(recordings)).toEqual([]);
  });

  it('keeps only the newest reports', async () => {
    const { app, headers, clock } = await start({
      recorderLimits: { maxDurationMs: 60_000, maxBytes: 10_000_000, keepReports: 2 },
    });
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      clock.advance(1_000);
      const created = await app.inject({
        method: 'POST',
        url: '/api/v1/diagnostics/reports',
        headers,
        payload: { description: `report ${String(i)}` },
      });
      ids.push(reportSchema.parse(created.json()).id);
    }
    const list = reportListSchema.parse(
      (await app.inject({ url: '/api/v1/diagnostics/reports', headers })).json(),
    );
    expect(list.reports.map((r) => r.id)).toEqual([ids[2], ids[1]]);
    const gone = await app.inject({
      url: `/api/v1/diagnostics/reports/${ids[0] ?? ''}/archive`,
      headers,
    });
    expect(gone.statusCode).toBe(404);
  });

  it('records the server log, without the device token', async () => {
    const { app, headers } = await start({}, 'info');
    await app.inject({ method: 'POST', url: '/api/v1/diagnostics/recording', headers });
    await app.inject({ url: '/api/v1/commands', headers });
    const report = reportSchema.parse(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/diagnostics/reports',
          headers,
          payload: { description: 'logs' },
        })
      ).json(),
    );
    const files = readZip(
      (await app.inject({ url: `/api/v1/diagnostics/reports/${report.id}/archive`, headers }))
        .rawPayload,
    );
    const log = files.get(`${report.id}/api.log`) ?? '';
    expect(log).toContain('request completed');
    expect(log).not.toContain(headers.authorization.slice('Bearer '.length));
  });
});
