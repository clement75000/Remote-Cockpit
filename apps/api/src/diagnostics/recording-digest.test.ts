import { describe, expect, it } from 'vitest';
import { describeCommand, digestRecording, type RecordingContents } from './recording-digest';

const at = (s: number) => new Date(Date.UTC(2026, 11, 3, 10, 0, s)).toISOString();
const empty: RecordingContents = {
  startedAt: Date.parse(at(0)),
  endedAt: Date.parse(at(59)),
  telemetry: [],
  commands: [],
  serverLog: [],
  clientEvents: [],
  notes: 0,
};

describe('digestRecording', () => {
  it('describes commands as analyze.mjs does', () => {
    expect(describeCommand({ type: 'fcu.toggle', button: 'AP1' })).toBe(
      'fcu.toggle (button="AP1")',
    );
    expect(describeCommand({ type: 'lights.all' })).toBe('lights.all');
  });

  it('is all zeros for an empty recording', () => {
    expect(digestRecording(empty)).toMatchObject({
      durationSeconds: 59,
      aircraft: null,
      simulator: 'unknown',
      commands: { total: 0, failed: 0, rejected: 0 },
      telemetryGaps: 0,
    });
  });

  it('counts each command once, by its last status, and lists those that did not confirm', () => {
    const command = { type: 'fcu.toggle', button: 'AP1' };
    const digest = digestRecording({
      ...empty,
      commands: [
        { id: 'a', status: 'pending', command },
        { id: 'a', status: 'failed', command, outcome: { code: 'NO_READBACK', detail: '' } },
        { id: 'b', status: 'pending', command },
        { id: 'b', status: 'confirmed', command, outcome: null },
        { id: 'c', status: 'rejected', command, outcome: { code: 'NOT_CONNECTED', detail: '' } },
        'garbage',
      ],
    });
    expect(digest.commands).toEqual({ total: 3, failed: 1, rejected: 1 });
    expect(digest.failedCommands).toEqual([
      'fcu.toggle (button="AP1") failed NO_READBACK',
      'fcu.toggle (button="AP1") rejected NOT_CONNECTED',
    ]);
  });

  it('counts HTTP errors and server warnings from the log', () => {
    const digest = digestRecording({
      ...empty,
      serverLog: [
        { level: 30, msg: 'request completed', res: { statusCode: 200 } },
        { level: 30, msg: 'request completed', res: { statusCode: 404 } },
        { level: 50, msg: 'request completed', res: { statusCode: 500 } },
        { level: 40, msg: 'METAR source unavailable' },
        { level: 40, msg: 'METAR source unavailable' },
        { level: 50, msg: 'event handler failed', err: { message: 'boom' } },
      ],
    });
    expect(digest.http).toEqual({ errors: 2, serverErrors: 1 });
    expect(digest.serverLog).toEqual({ warnings: 2, errors: 2 });
    expect(digest.serverMessages).toEqual([
      'request completed',
      'METAR source unavailable',
      'event handler failed — boom',
    ]);
  });

  it('counts what the clients saw', () => {
    const digest = digestRecording({
      ...empty,
      notes: 2,
      clientEvents: [
        { type: 'click', label: 'AP1' },
        { type: 'click', label: 'AP2' },
        { type: 'http', status: 503 },
        { type: 'http', status: null },
        { type: 'http', status: 200 },
        { type: 'error', message: 'x is undefined' },
      ],
    });
    expect(digest.client).toEqual({ taps: 2, errors: 1, failedRequests: 2 });
    expect(digest.clientErrors).toEqual(['x is undefined']);
    expect(digest.notes).toBe(2);
  });

  it('reads the aircraft, the simulator and gaps in the position stream', () => {
    const position = (s: number, payload: unknown = { lat: 1 }) => ({
      t: at(s),
      channel: 'aircraft.position',
      payload,
    });
    const digest = digestRecording({
      ...empty,
      telemetry: [
        {
          t: at(0),
          channel: 'simulator.connection',
          payload: { provider: 'simbridge', connection: 'connected', simulatorVersion: 'msfs2024' },
        },
        { t: at(0), channel: 'aircraft.identity', payload: { title: 'A32NX' } },
        position(1),
        position(2),
        position(9), // 7 s gap
        position(10, null), // disconnected: no gap counted across it
        position(30),
        position(31),
      ],
    });
    expect(digest).toMatchObject({
      aircraft: 'A32NX',
      simulator: 'simbridge connected (msfs2024)',
      telemetryGaps: 1,
    });
  });
});
