import { describe, expect, it } from 'vitest';
import { clientMessageSchema, healthResponseSchema, serverMessageSchema } from './index';

describe('WS contracts', () => {
  it('accepts a valid subscribe message', () => {
    const parsed = clientMessageSchema.safeParse({
      v: 1,
      kind: 'subscribe',
      channels: ['aircraft.position'],
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects unknown channels and wrong protocol versions', () => {
    expect(
      clientMessageSchema.safeParse({ v: 1, kind: 'subscribe', channels: ['lvars'] }).success,
    ).toBe(false);
    expect(clientMessageSchema.safeParse({ v: 2, kind: 'ping', id: 'a' }).success).toBe(false);
  });

  it('validates server events with ISO timestamps', () => {
    const event = {
      v: 1,
      kind: 'event',
      channel: 'commands',
      seq: 0,
      at: '2026-11-20T10:00:00.000Z',
      payload: {},
    };
    expect(serverMessageSchema.safeParse(event).success).toBe(true);
    expect(serverMessageSchema.safeParse({ ...event, at: 'yesterday' }).success).toBe(false);
  });
});

describe('Health contract', () => {
  it('requires simulator provider and connection state', () => {
    const health = {
      status: 'ok',
      version: '0.0.0',
      uptimeSeconds: 1,
      simulator: { provider: 'none', connection: 'disconnected' },
    };
    expect(healthResponseSchema.parse(health)).toEqual(health);
    expect(healthResponseSchema.safeParse({ ...health, simulator: {} }).success).toBe(false);
  });
});
