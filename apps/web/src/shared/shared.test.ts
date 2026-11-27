import { describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import type { ServerMessage } from '@remote-cockpit/shared';
import { queryKeys } from './api/query-keys';
import { applyServerMessage } from './telemetry/bridge';
import { TelemetryClient, type SocketLike } from './telemetry/telemetry-client';
import {
  formatAltitude,
  formatHeading,
  formatPosition,
  formatSpeed,
  formatVerticalSpeed,
} from './format/aviation-format';

describe('aviation formatters', () => {
  it('formats altitude rounded to 10 ft with thin-space grouping', () => {
    expect(formatAltitude(23_447)).toBe('23 450');
    expect(formatAltitude(392)).toBe('390');
    expect(formatAltitude(-30)).toBe('-30');
  });

  it('formats speeds, headings and vertical speeds', () => {
    expect(formatSpeed(249.6)).toBe('250');
    expect(formatSpeed(-0.4)).toBe('0');
    expect(formatHeading(5)).toBe('005');
    expect(formatHeading(0.2)).toBe('360');
    expect(formatHeading(-90)).toBe('270');
    expect(formatVerticalSpeed(1_804)).toBe('+1 800');
    expect(formatVerticalSpeed(-704)).toBe('-700');
    expect(formatVerticalSpeed(3)).toBe('0');
  });

  it('formats positions in degrees and decimal minutes', () => {
    expect(formatPosition(49.00969, 2.54795)).toBe("N49°00.58' E002°32.88'");
    expect(formatPosition(-33.9461, -118.4085)).toBe("S33°56.77' W118°24.51'");
    expect(formatPosition(10.99999999, 0)).toBe("N11°00.00' E000°00.00'");
  });
});

describe('applyServerMessage', () => {
  const position = {
    lat: 1,
    lon: 2,
    altitudeMsl: 3,
    indicatedAltitude: 3,
    heading: 4,
    track: 5,
    groundSpeed: 6,
    indicatedAirspeed: 7,
    verticalSpeed: 8,
    onGround: false,
  };

  it('writes valid snapshots and events into the matching query', () => {
    const client = new QueryClient();
    const event: ServerMessage = {
      v: 1,
      kind: 'event',
      channel: 'aircraft.position',
      seq: 0,
      at: '2026-11-20T10:00:00.000Z',
      payload: { sampledAt: 5, position },
    };
    expect(applyServerMessage(client, event)).toBe(true);
    expect(client.getQueryData(queryKeys.aircraftState())).toEqual({ sampledAt: 5, position });

    const snapshot: ServerMessage = {
      v: 1,
      kind: 'snapshot',
      channel: 'aircraft.identity',
      payload: null,
    };
    expect(applyServerMessage(client, snapshot)).toBe(true);
    expect(client.getQueryData(queryKeys.aircraftIdentity())).toBeNull();
  });

  it('ignores invalid payloads, unrouted channels and non-data messages', () => {
    const client = new QueryClient();
    const invalid: ServerMessage = {
      v: 1,
      kind: 'snapshot',
      channel: 'simulator.connection',
      payload: { provider: 'warp' },
    };
    expect(applyServerMessage(client, invalid)).toBe(false);
    expect(client.getQueryData(queryKeys.simulatorConnection())).toBeUndefined();
    expect(
      applyServerMessage(client, { v: 1, kind: 'snapshot', channel: 'network', payload: {} }),
    ).toBe(false);
    expect(applyServerMessage(client, { v: 1, kind: 'pong', id: '1' })).toBe(false);
  });
});

class FakeSocket implements SocketLike {
  readyState = 0;
  readonly sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { readonly data: unknown }) => void) | null = null;
  onclose: ((event: { readonly code: number }) => void) | null = null;
  closed = false;

  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.closed = true;
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(message: unknown): void {
    this.onmessage?.({ data: typeof message === 'string' ? message : JSON.stringify(message) });
  }
  drop(code = 1006): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

describe('TelemetryClient', () => {
  const setup = () => {
    vi.useFakeTimers();
    const sockets: FakeSocket[] = [];
    const messages: ServerMessage[] = [];
    const statuses: string[] = [];
    const onUnauthorized = vi.fn();
    const client = new TelemetryClient({
      url: 'ws://test/ws',
      token: 'tok',
      channels: ['aircraft.position'],
      onMessage: (m) => messages.push(m),
      onUnauthorized,
      onStatus: (s) => statuses.push(s),
      createSocket: () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket;
      },
    });
    return { client, sockets, messages, statuses, onUnauthorized };
  };

  it('authenticates, subscribes and forwards valid messages', () => {
    const { client, sockets, messages, statuses } = setup();
    client.start();
    client.start(); // idempotent
    const socket = sockets[0]!;
    socket.open();
    expect(socket.sent).toEqual([
      { v: 1, kind: 'auth', token: 'tok' },
      { v: 1, kind: 'subscribe', channels: ['aircraft.position'] },
    ]);
    socket.receive({ v: 1, kind: 'ready', deviceId: 'd1' });
    socket.receive('not json');
    socket.receive({ v: 9, kind: 'ready' });
    socket.receive(new ArrayBuffer(2));
    expect(messages).toEqual([{ v: 1, kind: 'ready', deviceId: 'd1' }]);
    expect(statuses).toEqual(['connecting', 'open']);

    vi.advanceTimersByTime(10_000);
    expect(socket.sent.at(-1)).toEqual({ v: 1, kind: 'ping', id: '1' });
    client.stop();
    vi.useRealTimers();
  });

  it('reconnects with exponential backoff and resets it once ready', () => {
    const { client, sockets } = setup();
    client.start();
    sockets[0]!.drop();
    vi.advanceTimersByTime(499);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);
    sockets[1]!.drop();
    vi.advanceTimersByTime(999);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(3);

    sockets[2]!.open();
    sockets[2]!.receive({ v: 1, kind: 'ready', deviceId: 'd1' });
    sockets[2]!.drop();
    vi.advanceTimersByTime(500);
    expect(sockets).toHaveLength(4);
    client.stop();
    vi.useRealTimers();
  });

  it('stops for good when the server rejects the token', () => {
    const { client, sockets, onUnauthorized } = setup();
    client.start();
    sockets[0]!.drop(4401);
    vi.advanceTimersByTime(60_000);
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(sockets).toHaveLength(1);
    client.stop();
    vi.useRealTimers();
  });

  it('changes its channels while connected and re-subscribes them all after a reconnect', () => {
    const { client, sockets } = setup();
    client.subscribe(['aircraft.systems']); // before the socket opens: sent with the first set
    client.start();
    sockets[0]!.open();
    expect(sockets[0]!.sent.at(-1)).toEqual({
      v: 1,
      kind: 'subscribe',
      channels: ['aircraft.position', 'aircraft.systems'],
    });
    client.subscribe(['aircraft.systems', 'traffic']); // only the new one is sent
    client.unsubscribe(['aircraft.position', 'aircraft.load']); // only the subscribed one
    expect(sockets[0]!.sent.slice(-2)).toEqual([
      { v: 1, kind: 'subscribe', channels: ['traffic'] },
      { v: 1, kind: 'unsubscribe', channels: ['aircraft.position'] },
    ]);
    sockets[0]!.drop();
    vi.advanceTimersByTime(500);
    sockets[1]!.open();
    expect(sockets[1]!.sent.at(-1)).toEqual({
      v: 1,
      kind: 'subscribe',
      channels: ['aircraft.systems', 'traffic'],
    });
    client.stop();
    vi.useRealTimers();
  });

  it('closes the socket on stop and ignores its late close event', () => {
    const { client, sockets } = setup();
    client.start();
    client.stop();
    expect(sockets[0]!.closed).toBe(true);
    sockets[0]!.drop();
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
    vi.useRealTimers();
  });
});
