import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { TestSimulatorProvider } from '@remote-cockpit/application/testing';
import { timestamp } from '@remote-cockpit/domain';
import {
  healthResponseSchema,
  serverMessageSchema,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { loadConfig, type AppConfig } from './config';
import { composeApp, type CompositionOverrides } from './composition-root';

const baseConfig = (): AppConfig => {
  const result = loadConfig({ RC_LOG_LEVEL: 'silent' });
  if (!result.ok) throw new Error('default config must be valid');
  return result.value;
};

let server: FastifyInstance | undefined;

const start = async (overrides: CompositionOverrides = {}): Promise<FastifyInstance> => {
  const composed = await composeApp(baseConfig(), {
    clock: { now: () => timestamp(0) },
    ...overrides,
  });
  server = composed.server;
  await server.ready();
  return server;
};

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('config', () => {
  it('defaults to localhost-only binding', () => {
    expect(baseConfig()).toMatchObject({ host: '127.0.0.1', port: 4380, simProvider: 'none' });
  });

  it('parses a comma-separated origin list', () => {
    const result = loadConfig({ RC_WEB_ORIGIN: 'http://a.local:5173, http://b.local:5173' });
    expect(result.ok && result.value.webOrigins).toEqual([
      'http://a.local:5173',
      'http://b.local:5173',
    ]);
  });

  it('reports every invalid variable', () => {
    const result = loadConfig({ RC_PORT: '99999', RC_SIM_PROVIDER: 'fsuipc' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.issues).toHaveLength(2);
  });
});

describe('GET /api/v1/health', () => {
  it('reports no provider in the Phase 0 default setup', async () => {
    const app = await start();
    const response = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(response.statusCode).toBe(200);
    const body = healthResponseSchema.parse(response.json());
    expect(body).toMatchObject({
      status: 'ok',
      simulator: { provider: 'none', connection: 'disconnected' },
    });
  });

  it('reflects an injected provider and its connection state', async () => {
    const provider = new TestSimulatorProvider();
    const app = await start({ provider });
    const before = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(before.json()).toMatchObject({ status: 'degraded', simulator: { provider: 'test' } });
    await provider.connect();
    const after = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(after.json()).toMatchObject({ status: 'ok', simulator: { connection: 'connected' } });
  });

  it('allows the configured web origin via CORS', async () => {
    const app = await start();
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
      headers: { origin: 'http://localhost:5173' },
    });
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});

describe('WS /ws', () => {
  const exchange = async (app: FastifyInstance, outgoing: string): Promise<ServerMessage> => {
    const ws = await app.injectWS('/ws');
    const reply = new Promise<ServerMessage>((resolve) => {
      ws.once('message', (data: Buffer) => {
        resolve(serverMessageSchema.parse(JSON.parse(data.toString())));
      });
    });
    ws.send(outgoing);
    const message = await reply;
    ws.terminate();
    return message;
  };

  it('answers ping with pong', async () => {
    const app = await start();
    expect(await exchange(app, JSON.stringify({ v: 1, kind: 'ping', id: 'abc' }))).toEqual({
      v: 1,
      kind: 'pong',
      id: 'abc',
    });
  });

  it('sends a connection snapshot on subscribe', async () => {
    const app = await start();
    const message = await exchange(
      app,
      JSON.stringify({ v: 1, kind: 'subscribe', channels: ['simulator.connection'] }),
    );
    expect(message).toEqual({
      v: 1,
      kind: 'snapshot',
      channel: 'simulator.connection',
      payload: { provider: 'none', connection: 'disconnected' },
    });
  });

  it('rejects malformed JSON and invalid envelopes', async () => {
    const app = await start();
    expect(await exchange(app, '{not json')).toMatchObject({ kind: 'error', code: 'INVALID_JSON' });
    expect(
      await exchange(app, JSON.stringify({ v: 1, kind: 'subscribe', channels: ['lvars'] })),
    ).toMatchObject({
      kind: 'error',
      code: 'INVALID_MESSAGE',
    });
  });
});
