import { describe, expect, it } from 'vitest';
import type { AircraftStateDto, SimulatorConnectionDto } from '@remote-cockpit/shared';
import { toAircraftStatusViewModel, type AircraftStatusInput } from '../models/aircraft-status';

const connected: SimulatorConnectionDto = {
  provider: 'simbridge',
  connection: 'connected',
  transports: {},
  simulatorVersion: 'msfs2020',
};
const climbing: AircraftStateDto = {
  sampledAt: 0,
  position: {
    lat: 49,
    lon: 2.5,
    altitudeMsl: 8_150,
    indicatedAltitude: 8_444,
    heading: 90,
    track: 92,
    groundSpeed: 280,
    indicatedAirspeed: 250,
    verticalSpeed: 2_480,
    onGround: false,
  },
};
const base: AircraftStatusInput = {
  identity: { typeId: 'FBW_A32NX', title: 'FlyByWire A320neo', capabilities: [] },
  state: climbing,
  receivedAt: 10_000,
  connection: connected,
  now: 10_500,
};

const valueOf = (input: AircraftStatusInput, id: string) =>
  toAircraftStatusViewModel(input).readouts.find((r) => r.id === id)?.value;

describe('toAircraftStatusViewModel', () => {
  it('formats a live sample', () => {
    const vm = toAircraftStatusViewModel(base);
    expect(vm).toMatchObject({
      title: 'FlyByWire A320neo',
      regime: 'CLIMB',
      stale: false,
      notice: null,
    });
    expect(vm.readouts.map((r) => [r.label, r.value])).toEqual([
      ['ALT', '8 440'],
      ['IAS', '250'],
      ['GS', '280'],
      ['V/S', '+2 480'],
      ['HDG', '090'],
      ['TRK', '092'],
    ]);
    expect(vm.position).toBe("N49°00.00' E002°30.00'");
  });

  it('marks data stale 2 s after the last sample arrived, using the client clock', () => {
    expect(toAircraftStatusViewModel({ ...base, now: 12_000 }).stale).toBe(false);
    const stale = toAircraftStatusViewModel({ ...base, now: 12_001 });
    expect(stale).toMatchObject({ stale: true, regime: null, position: null });
  });

  it('explains missing data', () => {
    const none = { ...base, state: null, identity: null };
    expect(toAircraftStatusViewModel({ ...none, connection: undefined }).notice).toBe(
      'Waiting for the simulator…',
    );
    expect(
      toAircraftStatusViewModel({ ...none, connection: { ...connected, connection: 'connecting' } })
        .notice,
    ).toBe('Waiting for the simulator…');
    expect(toAircraftStatusViewModel(none).notice).toContain('Waiting for an aircraft');
    expect(
      toAircraftStatusViewModel({ ...none, connection: { ...connected, provider: 'none' } }).notice,
    ).toContain('No simulator provider');
    expect(valueOf(none, 'alt')).toBeNull();
    expect(toAircraftStatusViewModel(none).stale).toBe(true);
  });
});
