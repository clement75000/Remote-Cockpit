import { describe, expect, it } from 'vitest';
import {
  aircraftIdentityDtoSchema,
  aircraftStateDtoSchema,
  clientMessageSchema,
  healthResponseSchema,
  mapSourcesResponseSchema,
  pairingRequestSchema,
  serverMessageSchema,
} from './index';

describe('WS contracts', () => {
  it('accepts valid auth and subscribe messages', () => {
    expect(clientMessageSchema.safeParse({ v: 1, kind: 'auth', token: 't' }).success).toBe(true);
    const subscribe = { v: 1, kind: 'subscribe', channels: ['aircraft.position'] };
    expect(clientMessageSchema.safeParse(subscribe).success).toBe(true);
  });

  it('rejects unknown channels and wrong protocol versions', () => {
    const lvars = { v: 1, kind: 'subscribe', channels: ['lvars'] };
    expect(clientMessageSchema.safeParse(lvars).success).toBe(false);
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
  it('requires simulator provider, connection and transports', () => {
    const health = {
      status: 'ok',
      version: '0.0.0',
      commit: 'abc1234',
      uptimeSeconds: 1,
      simulator: {
        provider: 'none',
        connection: 'disconnected',
        transports: {},
        simulatorVersion: null,
      },
    };
    expect(healthResponseSchema.parse(health)).toEqual(health);
    expect(healthResponseSchema.safeParse({ ...health, simulator: {} }).success).toBe(false);
  });
});

describe('Aircraft contracts', () => {
  it('allows null before an aircraft is detected', () => {
    expect(aircraftIdentityDtoSchema.parse(null)).toBeNull();
    expect(aircraftStateDtoSchema.parse(null)).toBeNull();
  });

  it('rejects out-of-range positions and unknown capabilities', () => {
    const position = {
      lat: 91,
      lon: 0,
      altitudeMsl: 0,
      indicatedAltitude: 0,
      heading: 0,
      track: 0,
      groundSpeed: 0,
      indicatedAirspeed: 0,
      verticalSpeed: 0,
      onGround: true,
    };
    expect(aircraftStateDtoSchema.safeParse({ sampledAt: 1, position }).success).toBe(false);
    const identity = { typeId: 'FBW_A32NX', title: 'A320', capabilities: ['warpDrive'] };
    expect(aircraftIdentityDtoSchema.safeParse(identity).success).toBe(false);
  });
});

describe('Pairing contract', () => {
  it('requires a six-digit code and a device name', () => {
    expect(pairingRequestSchema.safeParse({ code: '123456', deviceName: 'iPad' }).success).toBe(
      true,
    );
    expect(pairingRequestSchema.safeParse({ code: '12345', deviceName: 'iPad' }).success).toBe(
      false,
    );
    expect(pairingRequestSchema.safeParse({ code: '123456', deviceName: '  ' }).success).toBe(
      false,
    );
  });
});

describe('Map sources contract', () => {
  it('reads the answer of a server from before terrain as one without it', () => {
    expect(mapSourcesResponseSchema.parse({ sources: [] })).toEqual({ sources: [], terrain: null });
  });
});
