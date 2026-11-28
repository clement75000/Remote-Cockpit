import { describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import { ManualClock, sampleCockpitState } from '@remote-cockpit/application/testing';
import { timestamp } from '@remote-cockpit/domain';
import { SimConnectTransport } from '../simconnect-transport';
import {
  A32NX_COCKPIT_FIRST_VARIABLE,
  FakeSimConnectConnector,
  a32nxCockpitValues,
} from '../testing';
import { CAMERA_SIMVARS, toCameraState, translateCameraCommand, withCamera } from './camera';
import { a32nxProfile } from './profiles';

const set = (name: string, value: number) => ({ kind: 'setSimVar', name, unit: 'number', value });
const view = (type: number, index: number) => ({
  kind: 'setSimVars',
  variables: [
    { name: 'CAMERA VIEW TYPE AND INDEX:0', unit: 'number', value: type },
    { name: 'CAMERA VIEW TYPE AND INDEX:1', unit: 'number', value: index },
  ],
});
/** state, view type, view index, then MAX for pilot, instrument, quickview, external quickview. */
const cockpitPilot = [2, 1, 2, 5, 8, 6, 7];

describe('camera read-back', () => {
  it('reads the mode, the view and how many views each type has', () => {
    expect(toCameraState(cockpitPilot)).toEqual({
      mode: 'cockpit',
      view: { type: 'pilot', index: 2 },
      viewCounts: { pilot: 5, instrument: 8, quickview: 6, externalQuickview: 7 },
    });
    expect(toCameraState([3, 4, 1, 5, 8, 6, 7])?.view).toEqual({
      type: 'externalQuickview',
      index: 1,
    });
  });

  it('shows no view outside the view type mode, and other modes as other', () => {
    expect(toCameraState([4, 1, 2, 5, 8, 6, 7])).toMatchObject({ mode: 'drone', view: null });
    expect(toCameraState([17, 0, 0, 0, 0, 0, 0])).toMatchObject({ mode: 'other', view: null });
    expect(toCameraState([2, 0, 0, -1, Number.NaN, 0, 0])?.viewCounts).toEqual({
      pilot: 0,
      instrument: 0,
      quickview: 0,
      externalQuickview: 0,
    });
  });

  it('is null in the menus, the world map and the hangar, where no aircraft is loaded', () => {
    for (const state of [0, 1, 11, 12, 13, 14, 15, 21]) {
      expect(toCameraState([state, 0, 0, 5, 8, 6, 7])).toBeNull();
    }
    expect(toCameraState([9, 0, 0, 5, 8, 6, 7])).toMatchObject({ mode: 'showcase' });
  });

  it('is null without a camera state', () => {
    expect(toCameraState([])).toBeNull();
    expect(toCameraState(['x'])).toBeNull();
    expect(CAMERA_SIMVARS).toHaveLength(cockpitPilot.length);
  });
});

describe('camera commands', () => {
  const cockpit = toCameraState(cockpitPilot);

  it('writes the camera state, the view type and index, and the reset action', () => {
    expect(translateCameraCommand({ type: 'camera.setMode', mode: 'showcase' }, cockpit)).toEqual([
      set('CAMERA STATE', 9),
    ]);
    expect(
      translateCameraCommand({ type: 'camera.selectView', view: 'instrument', index: 3 }, cockpit),
    ).toEqual([view(2, 3)]);
    expect(
      translateCameraCommand(
        { type: 'camera.selectView', view: 'externalQuickview', index: 0 },
        cockpit,
      ),
    ).toEqual([set('CAMERA STATE', 3), view(4, 0)]);
    expect(translateCameraCommand({ type: 'camera.reset' }, null)).toEqual([
      set('CAMERA REQUEST ACTION', 1),
    ]);
  });

  it('composes into the A32NX mapping', () => {
    const mapping = a32nxProfile.cockpit;
    expect(mapping?.variables.slice(-CAMERA_SIMVARS.length)).toEqual(CAMERA_SIMVARS);
    expect(a32nxProfile.capabilities.capabilities.has('camera')).toBe(true);
  });
});

describe('camera through the transport', () => {
  it('reads cameras with the flight deck and writes the camera SimVars', async () => {
    const connector = new FakeSimConnectConnector();
    const transport = new SimConnectTransport({ connector, clock: new ManualClock(5_000) });
    const events: ProviderEvent[] = [];
    transport.onEvent((event) => events.push(event));
    await transport.start();
    const session = connector.session;
    session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, [...a32nxCockpitValues(), ...cockpitPilot]);
    const sampled = events.findLast((event) => event.type === 'aircraft.cockpitSampled');
    expect(sampled?.type === 'aircraft.cockpitSampled' && sampled.state.camera?.mode).toBe(
      'cockpit',
    );
    await transport.execute({ type: 'camera.selectView', view: 'quickview', index: 1 });
    await transport.execute({ type: 'ground.parkingBrake', on: false });
    expect(session.actions).toEqual([
      {
        kind: 'writeTogether',
        writes: [
          { name: 'CAMERA VIEW TYPE AND INDEX:0', value: 3 },
          { name: 'CAMERA VIEW TYPE AND INDEX:1', value: 1 },
        ],
      },
      { kind: 'write', name: 'L:A32NX_PARK_BRAKE_LEVER_POS', value: 0 },
    ]);
  });

  it('keeps the aircraft state when the camera values are missing', () => {
    const state = sampleCockpitState();
    const mapping = withCamera({
      variables: [],
      toCockpitState: () => state,
      translate: () => [{ kind: 'sendEvent', name: 'APU_START', value: 1 }],
    });
    expect(mapping.toCockpitState([], timestamp(0))?.camera).toBeNull();
    expect(mapping.translate({ type: 'apu.start' }, state, [])).toHaveLength(1);
    expect(mapping.translate({ type: 'camera.reset' }, state, [])).toEqual([
      set('CAMERA REQUEST ACTION', 1),
    ]);
  });
});
