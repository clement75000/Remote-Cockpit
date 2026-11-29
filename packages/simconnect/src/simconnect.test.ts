import { describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import { ManualClock } from '@remote-cockpit/application/testing';
import { a32nxProfile, genericProfile, resolveProfile } from './profiles/profiles';
import { POSITION_SIMVARS, toPositionState } from './position-simvars';
import { SimConnectTransport, detectSimulatorVersion } from './simconnect-transport';
import { FakeSimConnectConnector } from './testing/fake-simconnect';

// lat, lon, alt, hdg, trk, gs, ias, vs, onGround
const PARKED_AT_LFPG = [49.0097, 2.5479, 392, 268.4, 268.4, 0.2, 0, 0, 1, 380] as const;
/** What MSFS 2020 reports for the FlyByWire A32NX, whatever the livery. */
const FBW_PATH = 'SimObjects\\Airplanes\\FlyByWire_A320_NEO\\aircraft.CFG';

describe('aircraft profiles', () => {
  it.each([
    'FlyByWire A320neo (LEAP)',
    'Airbus A320 Neo FlyByWire',
    'FBW A320neo',
    'A32NX Development',
  ])('matches "%s" to the A32NX profile', (title) => {
    expect(resolveProfile(title)).toBe(a32nxProfile);
  });

  it.each(['FlyByWire A380X', 'Airbus A320neo Asobo', 'Cessna 172 Skyhawk', ''])(
    'falls back to the generic profile for "%s"',
    (title) => {
      expect(resolveProfile(title)).toBe(genericProfile);
    },
  );

  it('matches any livery of the A32NX package by its aircraft.cfg path', () => {
    expect(resolveProfile('Airbus A320 Neo Air France Champagneux 2021', FBW_PATH)).toBe(
      a32nxProfile,
    );
  });

  it.each([
    'SimObjects\\Airplanes\\FlyByWire_A380_842\\aircraft.cfg',
    'SimObjects\\Airplanes\\Asobo_A320_NEO\\aircraft.cfg',
  ])('does not take another aircraft package (%s) for the A32NX', (path) => {
    expect(resolveProfile('Airbus A320 Neo Air France', path)).toBe(genericProfile);
  });

  it('gives the generic profile no aircraft-specific capabilities', () => {
    expect(genericProfile.capabilities.capabilities.size).toBe(0);
    expect(a32nxProfile.capabilities.capabilities.has('fcu')).toBe(true);
  });
});

describe('toPositionState', () => {
  it('maps raw simvars into domain units', () => {
    const position = toPositionState(PARKED_AT_LFPG);
    expect(position).toEqual({
      position: { lat: 49.0097, lon: 2.5479 },
      altitudeMsl: 392,
      indicatedAltitude: 380,
      heading: 268.4,
      track: 268.4,
      groundSpeed: 0.2,
      indicatedAirspeed: 0,
      verticalSpeed: 0,
      onGround: true,
    });
  });

  it('normalises headings and rejects malformed or out-of-range samples', () => {
    const wrapped: number[] = [...PARKED_AT_LFPG];
    wrapped[3] = 360;
    wrapped[8] = 0;
    expect(toPositionState(wrapped)).toMatchObject({ heading: 0, onGround: false });
    expect(toPositionState(PARKED_AT_LFPG.slice(0, 5))).toBeNull();
    expect(toPositionState(PARKED_AT_LFPG.slice(0, 9))).toBeNull();
    expect(toPositionState([...PARKED_AT_LFPG.slice(0, 8), 'x'])).toBeNull();
    expect(toPositionState([Number.NaN, ...PARKED_AT_LFPG.slice(1)])).toBeNull();
    expect(toPositionState([95, ...PARKED_AT_LFPG.slice(1)])).toBeNull();
    expect(toPositionState([0, 181, ...PARKED_AT_LFPG.slice(2)])).toBeNull();
  });

  it('declares the variables in the order the mapper expects', () => {
    expect(POSITION_SIMVARS.map((v) => v.name)[0]).toBe('PLANE LATITUDE');
    expect(POSITION_SIMVARS).toHaveLength(10);
  });
});

describe('detectSimulatorVersion', () => {
  it('recognises MSFS 2020 and 2024', () => {
    expect(detectSimulatorVersion('KittyHawk')).toBe('msfs2020');
    expect(detectSimulatorVersion('SunRise')).toBe('msfs2024');
    expect(detectSimulatorVersion('Lockheed Martin Prepar3D')).toBe('unknown');
  });
});

describe('SimConnectTransport', () => {
  const setup = () => {
    const connector = new FakeSimConnectConnector();
    const transport = new SimConnectTransport({ connector, clock: new ManualClock(42) });
    const events: ProviderEvent[] = [];
    transport.onEvent((event) => events.push(event));
    return { connector, transport, events };
  };

  it('explains an empty open error', async () => {
    const { connector, transport } = setup();
    connector.failWith = new Error('');
    const result = await transport.start();
    if (result.ok || result.error.kind !== 'unreachable') throw new Error('expected unreachable');
    expect(result.error.detail).toContain('MSFS');
  });

  it('reports the simulator as unreachable when open fails', async () => {
    const { connector, transport } = setup();
    connector.failWith = new Error('ECONNREFUSED');
    expect(await transport.start()).toEqual({
      ok: false,
      error: { kind: 'unreachable', transport: 'simconnect', detail: 'ECONNREFUSED' },
    });
    expect(transport.status()).toBe('disconnected');
  });

  it('detects the aircraft from its title, then publishes samples', async () => {
    const { connector, transport, events } = setup();
    expect((await transport.start()).ok).toBe(true);
    expect(transport.simulatorVersion()).toBe('msfs2020');

    connector.session.push('PLANE LATITUDE', PARKED_AT_LFPG);
    expect(events.some((e) => e.type === 'aircraft.stateSampled')).toBe(false);

    connector.session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    connector.session.push('TITLE', ['FlyByWire A320neo (LEAP)']); // unchanged: no re-detect
    connector.session.push('PLANE LATITUDE', PARKED_AT_LFPG);
    connector.session.push('PLANE LATITUDE', [Number.NaN]); // dropped

    const detected = events.filter((e) => e.type === 'aircraft.detected');
    const samples = events.flatMap((e) => (e.type === 'aircraft.stateSampled' ? [e.state] : []));
    expect(detected).toHaveLength(1);
    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({
      identity: { typeId: 'FBW_A32NX', title: 'FlyByWire A320neo (LEAP)' },
      sampledAt: 42,
    });
  });

  it('re-detects when the aircraft changes', async () => {
    const { connector, transport, events } = setup();
    await transport.start();
    connector.session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    connector.session.push('TITLE', ['Cessna 172 Skyhawk']);
    const types = events.flatMap((e) =>
      e.type === 'aircraft.detected' ? [e.aircraft.identity.typeId] : [],
    );
    expect(types).toEqual(['FBW_A32NX', 'GENERIC']);
  });

  it('identifies a livery with its own title from the aircraft.cfg path', async () => {
    const { connector, transport, events } = setup();
    await transport.start();
    connector.session.loadedAircraftPath = FBW_PATH;
    connector.session.push('TITLE', ['Airbus A320 Neo Air France Champagneux 2021']);
    await Promise.resolve();
    const detected = events.flatMap((e) => (e.type === 'aircraft.detected' ? [e.aircraft] : []));
    expect(detected.map((aircraft) => aircraft.identity.typeId)).toEqual(['GENERIC', 'FBW_A32NX']);
    expect(detected.at(-1)?.capabilities.capabilities.has('fcu')).toBe(true);
  });

  it('ignores a path answer for an aircraft that has since changed', async () => {
    const { connector, transport, events } = setup();
    await transport.start();
    connector.session.loadedAircraftPath = FBW_PATH;
    connector.session.push('TITLE', ['Airbus A320 Neo Air France']);
    connector.session.loadedAircraftPath =
      'SimObjects\\Airplanes\\Asobo_C172sp_AS1000\\aircraft.cfg';
    connector.session.push('TITLE', ['Cessna 172 Skyhawk']);
    await Promise.resolve();
    const types = events.flatMap((e) =>
      e.type === 'aircraft.detected' ? [e.aircraft.identity.typeId] : [],
    );
    expect(types).toEqual(['GENERIC', 'GENERIC']);
  });

  it('corrects a path asked mid-load when the simulator announces the loaded aircraft', async () => {
    const { connector, transport, events } = setup();
    await transport.start();
    connector.session.push('TITLE', ['Airbus A320 Neo Air France']); // path not known yet
    await Promise.resolve();
    connector.session.loadAircraft(FBW_PATH);
    connector.session.loadAircraft(FBW_PATH); // same aircraft: no re-detect
    const types = events.flatMap((e) =>
      e.type === 'aircraft.detected' ? [e.aircraft.identity.typeId] : [],
    );
    expect(types).toEqual(['GENERIC', 'FBW_A32NX']);
  });

  it('lets an AircraftLoaded event win over an older path answer', async () => {
    const { connector, transport, events } = setup();
    await transport.start();
    connector.session.push('TITLE', ['Airbus A320 Neo Air France']); // asks, answer pending: ''
    connector.session.loadAircraft(FBW_PATH);
    await Promise.resolve();
    expect(events.filter((e) => e.type === 'aircraft.detected').at(-1)).toMatchObject({
      aircraft: { identity: { typeId: 'FBW_A32NX' } },
    });
  });

  it('waits for a title before detecting from an AircraftLoaded event', async () => {
    const { connector, transport, events } = setup();
    await transport.start();
    connector.session.loadAircraft(FBW_PATH);
    expect(events.some((e) => e.type === 'aircraft.detected')).toBe(false);
    connector.session.push('TITLE', ['Airbus A320 Neo Air France']);
    await Promise.resolve();
    expect(events.filter((e) => e.type === 'aircraft.detected').at(-1)).toMatchObject({
      aircraft: { identity: { typeId: 'FBW_A32NX' } },
    });
  });

  it('announces every flight the simulator loads, restarts included', async () => {
    const { connector, transport, events } = setup();
    await transport.start();
    connector.session.loadFlight('flights/custom/eddm.flt');
    connector.session.loadFlight('  ');
    expect(events.filter((e) => e.type === 'simulator.flightLoaded')).toEqual([
      { type: 'simulator.flightLoaded', flight: 'flights/custom/eddm.flt' },
      { type: 'simulator.flightLoaded', flight: null },
    ]);
    connector.session.quit();
    connector.session.loadFlight('after-quit.flt'); // unsubscribed with the session
    expect(events.filter((e) => e.type === 'simulator.flightLoaded')).toHaveLength(2);
  });

  it('goes disconnected and unsubscribes when the simulator quits', async () => {
    const { connector, transport, events } = setup();
    await transport.start();
    expect(await transport.start()).toEqual({ ok: true, value: undefined }); // idempotent
    connector.session.quit();
    expect(transport.status()).toBe('disconnected');
    expect(transport.simulatorVersion()).toBeNull();
    expect(connector.session.subscriptions.size).toBe(0);
    expect(events.at(-1)).toEqual({ type: 'simulator.connectionChanged', status: 'disconnected' });
  });

  it('closes the session on stop and honours aborted signals', async () => {
    const { connector, transport } = setup();
    await transport.start();
    await transport.stop();
    expect(connector.session.closed).toBe(true);

    const controller = new AbortController();
    controller.abort();
    expect(await transport.start(controller.signal)).toEqual({
      ok: false,
      error: { kind: 'aborted' },
    });
  });

  it('closes a session that opened after the signal was aborted', async () => {
    const { connector, transport } = setup();
    const controller = new AbortController();
    const started = transport.start(controller.signal);
    controller.abort();
    expect(await started).toEqual({ ok: false, error: { kind: 'aborted' } });
    expect(connector.session.closed).toBe(true);
    expect(transport.status()).toBe('disconnected');
  });
});
