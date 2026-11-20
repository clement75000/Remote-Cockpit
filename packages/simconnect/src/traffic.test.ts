import { describe, expect, it } from 'vitest';
import { ManualClock, ManualScheduler } from '@remote-cockpit/application/testing';
import type { ProviderEvent } from '@remote-cockpit/application';
import { relativeAltitudeLabel, type TrafficTarget } from '@remote-cockpit/domain';
import { SimConnectTransport } from './simconnect-transport';
import { FakeSimConnectConnector } from './testing/fake-simconnect';
import { aircraftType, toTrafficTarget, trafficAround } from './traffic-simvars';

const object = (objectId: number, overrides: Partial<Record<number, string | number>> = {}) => {
  const values: (string | number)[] = [
    'F-GKXA', // ATC ID
    'AFR', // ATC AIRLINE
    '1234', // ATC FLIGHT NUMBER
    'TT:ATCCOM.AC_MODEL_A320.0.text', // ATC MODEL
    49.1, // latitude
    2.6, // longitude
    6040, // altitude ft
    271.4, // heading true
    210.6, // ground speed
    -812, // vertical speed
    0, // on ground
  ];
  for (const [index, value] of Object.entries(overrides)) values[Number(index)] = value as never;
  return { objectId, values };
};

describe('traffic from SimConnect', () => {
  it('maps the variables of another aircraft to a traffic target', () => {
    expect(toTrafficTarget(object(7))).toEqual({
      id: 'sim-7',
      callsign: 'AFR1234',
      aircraftType: 'A320',
      position: { lat: 49.1, lon: 2.6 },
      altitudeFt: 6040,
      headingTrue: 271.4,
      groundSpeedKt: 211,
      verticalSpeedFpm: -812,
      onGround: false,
      source: 'simulator',
    });
  });

  it('falls back to the registration and plain model names, and skips unplaced objects', () => {
    expect(toTrafficTarget(object(8, { 1: '', 2: '' }))?.callsign).toBe('F-GKXA');
    expect(aircraftType('Boeing 737-800')).toBe('Boeing 737-800');
    expect(aircraftType(null)).toBeNull();
    expect(toTrafficTarget(object(9, { 4: 0, 5: 0 }))).toBeNull();
    expect(toTrafficTarget(object(9, { 10: 1 }))?.onGround).toBe(true);
  });

  it('leaves the user aircraft out of the picture', () => {
    const own = { lat: 49.1, lon: 2.6 };
    const others = trafficAround([object(1), object(2, { 4: 49.2 })], own);
    expect(others.map((t) => t.id)).toEqual(['sim-2']);
    expect(trafficAround([object(1)], null)).toHaveLength(1);
  });

  it('polls nearby aircraft every 2 s while connected, then stops', async () => {
    const connector = new FakeSimConnectConnector();
    const session = connector.session;
    session.nearby = [object(3)];
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const transport = new SimConnectTransport({
      connector,
      clock,
      traffic: { scheduler, radiusNm: 40 },
    });
    const traffic: (readonly TrafficTarget[])[] = [];
    transport.onEvent((event: ProviderEvent) => {
      if (event.type === 'traffic.updated') traffic.push(event.targets);
    });
    await transport.start();
    const settle = async () => {
      for (let i = 0; i < 3; i++) await Promise.resolve();
    };
    scheduler.advance(0);
    await settle();
    expect(session.nearbyRequests).toEqual([40 * 1852]);
    expect(traffic.at(-1)?.map((t) => t.callsign)).toEqual(['AFR1234']);
    scheduler.advance(2_000);
    await settle();
    expect(session.nearbyRequests).toHaveLength(2);
    await transport.stop();
    scheduler.advance(10_000);
    await settle();
    expect(session.nearbyRequests).toHaveLength(2);
  });
});

describe('relativeAltitudeLabel', () => {
  const target = (altitudeFt: number, verticalSpeedFpm = 0) =>
    ({ altitudeFt, verticalSpeedFpm }) as TrafficTarget;
  it('shows hundreds of feet with a sign and a trend arrow, as on a TCAS display', () => {
    expect(relativeAltitudeLabel(target(6_500, 900), 6_000)).toBe('+05↑');
    expect(relativeAltitudeLabel(target(4_800, -1_200), 6_000)).toBe('-12↓');
    expect(relativeAltitudeLabel(target(6_020), 6_000)).toBe('00');
    expect(relativeAltitudeLabel(target(30_000), 6_000)).toBe('+99');
  });
});
