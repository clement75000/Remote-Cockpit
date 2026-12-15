import { describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import {
  ManualClock,
  ManualScheduler,
  sampleCockpitState,
} from '@remote-cockpit/application/testing';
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
/** state, view type, view index, then MAX for pilot, instrument, quickview, external, fixed. */
const cockpitPilot = [2, 1, 2, 5, 8, 6, 7, 19];

describe('camera read-back', () => {
  it('reads the mode, the view and how many views each type has', () => {
    expect(toCameraState(cockpitPilot)).toEqual({
      mode: 'cockpit',
      view: { type: 'pilot', index: 2 },
      viewCounts: { pilot: 5, instrument: 8, quickview: 6, externalQuickview: 7, fixed: 19 },
    });
    expect(toCameraState([3, 4, 1, 5, 8, 6, 7])?.view).toEqual({
      type: 'externalQuickview',
      index: 1,
    });
  });

  it("reads the aircraft's fixed cameras (view type 5 in the fixed mode)", () => {
    expect(toCameraState([5, 5, 13, 5, 8, 6, 7, 19])).toMatchObject({
      mode: 'fixed',
      view: { type: 'fixed', index: 13 },
    });
    expect(toCameraState([2, 5, 13, 5, 8, 6, 7, 19])?.view).toBeNull();
  });

  it('shows no view outside the view type mode, and other modes as other', () => {
    expect(toCameraState([4, 1, 2, 5, 8, 6, 7])).toMatchObject({ mode: 'drone', view: null });
    expect(toCameraState([17, 0, 0, 0, 0, 0, 0])).toMatchObject({ mode: 'other', view: null });
    expect(toCameraState([2, 0, 0, -1, Number.NaN, 0, 0])?.viewCounts).toEqual({
      pilot: 0,
      instrument: 0,
      quickview: 0,
      externalQuickview: 0,
      fixed: 0,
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

  it('switches to the fixed mode to pick an aircraft camera', () => {
    expect(
      translateCameraCommand({ type: 'camera.selectView', view: 'fixed', index: 13 }, cockpit),
    ).toEqual([set('CAMERA STATE', 5), view(5, 13)]);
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

  it('writes the view again once a camera mode change has completed', async () => {
    const connector = new FakeSimConnectConnector();
    const scheduler = new ManualScheduler(new ManualClock(5_000));
    const transport = new SimConnectTransport({
      connector,
      clock: new ManualClock(5_000),
      scheduler,
    });
    await transport.start();
    const session = connector.session;
    session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, [...a32nxCockpitValues(), ...cockpitPilot]);
    await transport.execute({ type: 'camera.selectView', view: 'fixed', index: 13 });
    const window = {
      kind: 'writeTogether',
      writes: [
        { name: 'CAMERA VIEW TYPE AND INDEX:0', value: 5 },
        { name: 'CAMERA VIEW TYPE AND INDEX:1', value: 13 },
      ],
    };
    expect(session.actions).toEqual([{ kind: 'write', name: 'CAMERA STATE', value: 5 }, window]);
    scheduler.advance(1_000);
    expect(session.actions).toEqual([
      { kind: 'write', name: 'CAMERA STATE', value: 5 },
      window,
      window,
      window,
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

describe('camera travelling plans through the transport', () => {
  /** state 7: the 6DOF camera, which reads as `other`. */
  const sixDof = [7, 0, 0, 5, 8, 6, 7];
  /** Parked, heading north: AGL, lat, lon, alt, heading, ground speed. */
  const pose = [0, 49, 2.5, 100, 0, 0];

  const setup = async () => {
    const connector = new FakeSimConnectConnector();
    const clock = new ManualClock(5_000);
    const transport = new SimConnectTransport({ connector, clock });
    await transport.start();
    const session = connector.session;
    session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    const camera = (values: readonly number[]) => {
      session.push(A32NX_COCKPIT_FIRST_VARIABLE, [...a32nxCockpitValues(), ...values]);
    };
    camera(cockpitPilot);
    const frame = (ms: number) => {
      clock.advance(ms);
      session.push('PLANE ALT ABOVE GROUND', pose);
    };
    return { transport, session, camera, frame, clock };
  };

  it('translates into a travel that knows the eyepoint and the view to give back', () => {
    const cockpit = toCameraState(cockpitPilot);
    expect(translateCameraCommand({ type: 'camera.travel', plan: 'gateOrbit' }, cockpit)).toEqual([
      { kind: 'cameraTravel', plan: 'gateOrbit', eyepoint: [0, 2.5, 15], restore: cockpit },
    ]);
    expect(
      translateCameraCommand({ type: 'camera.travel', plan: 'gateOrbit' }, cockpit, {
        eyepoint: [0, 3, 10],
      })[0],
    ).toMatchObject({ eyepoint: [0, 3, 10] });
    expect(
      translateCameraCommand({ type: 'camera.travel', plan: 'fixedCuts', holdSec: 10 }, cockpit)[0],
    ).toMatchObject({ kind: 'cameraTravel', plan: 'fixedCuts', holdSec: 10 });
    expect(translateCameraCommand({ type: 'camera.stopTravel' }, cockpit)).toEqual([
      { kind: 'cameraTravelStop' },
    ]);
  });

  it('places the camera on every frame, relative to the eyepoint, then gives the view back', async () => {
    const { transport, session, camera, frame } = await setup();
    await transport.execute({ type: 'camera.travel', plan: 'gateOrbit' });
    frame(0);
    camera(sixDof);
    frame(1_000);
    expect(session.camera6dof).toHaveLength(2);
    for (const placement of session.camera6dof) {
      expect(placement.heading).toBeGreaterThanOrEqual(-180);
      expect(placement.heading).toBeLessThanOrEqual(180);
    }
    // gate orbit starts 50 m off the nose-right quarter; the eyepoint is 15 m ahead, 2.5 m up.
    const [x, , z] = session.camera6dof[0]?.position ?? [0, 0, 0];
    expect(Math.hypot(x, z + 15)).toBeGreaterThan(30);
    frame(60_000);
    expect(session.camera6dof).toHaveLength(2);
    // Back to the cockpit, then the pilot's own view.
    expect(session.actions).toEqual([
      { kind: 'write', name: 'CAMERA STATE', value: 2 },
      {
        kind: 'writeTogether',
        writes: [
          { name: 'CAMERA VIEW TYPE AND INDEX:0', value: 1 },
          { name: 'CAMERA VIEW TYPE AND INDEX:1', value: 2 },
        ],
      },
    ]);
    // The subscription is gone.
    frame(100);
    expect(session.camera6dof).toHaveLength(2);
  });

  it("places the camera relative to the simulator's eyepoint, the profile's only without it", async () => {
    const firstPlacement = async (eyepointFeet?: readonly [number, number, number]) => {
      const { transport, session, camera } = await setup();
      await transport.execute({ type: 'camera.travel', plan: 'gateOrbit' });
      camera(sixDof);
      session.push('PLANE ALT ABOVE GROUND', [
        ...pose,
        100,
        ...(eyepointFeet ? [eyepointFeet] : []),
      ]);
      return session.camera6dof[0]?.position ?? [0, 0, 0];
    };
    const feet = (m: number) => m / 0.3048;
    const assumed = await firstPlacement();
    const read = await firstPlacement([feet(-0.53), feet(1.33), feet(13.33)]);
    // The A32NX's eyepoint as the simulator gives it, against the profile's [0, 2.5, 15].
    expect(read[0] - assumed[0]).toBeCloseTo(0.53, 6);
    expect(read[1] - assumed[1]).toBeCloseTo(1.17, 6);
    expect(read[2] - assumed[2]).toBeCloseTo(1.67, 6);
    // All zeros: the simulator does not know it, so the profile's stands.
    expect(await firstPlacement([0, 0, 0])).toEqual(assumed);
  });

  it("follows the simulator's clock, not when the frames arrive", async () => {
    const { transport, session, camera, clock } = await setup();
    const at = (wallMs: number, simSec: number) => {
      clock.advance(wallMs);
      session.push('PLANE ALT ABOVE GROUND', [...pose, simSec]);
    };
    await transport.execute({ type: 'camera.travel', plan: 'gateOrbit' });
    camera(sixDof);
    at(0, 1_000);
    at(60_000, 1_001); // a minute of PC time, one simulator second (paused, or a late burst)
    expect(session.camera6dof).toHaveLength(2);
    expect(session.actions).toEqual([]);
    at(10, 1_030); // the simulator's 24 s are over
    expect(session.camera6dof).toHaveLength(2);
    expect(session.actions).toHaveLength(2); // the view comes back
  });

  it('plays a view sequence: each view in turn, then the view from before', async () => {
    const { transport, session, camera, clock } = await setup();
    const at = (wallMs: number, simSec: number) => {
      clock.advance(wallMs);
      session.push('PLANE ALT ABOVE GROUND', [...pose, simSec]);
    };
    const seat = (index: number) => ({
      kind: 'writeTogether',
      writes: [
        { name: 'CAMERA VIEW TYPE AND INDEX:0', value: 1 },
        { name: 'CAMERA VIEW TYPE AND INDEX:1', value: index },
      ],
    });
    await transport.execute({ type: 'camera.travel', plan: 'interiorCuts' });
    at(0, 100);
    expect(session.actions).toEqual([seat(1)]);
    camera([2, 1, 1, 5, 8, 6, 7, 19]);
    at(6_000, 106);
    // The simulator shows seat 3 for seat 4: that is the view now, not the pilot's choice.
    camera([2, 1, 3, 5, 8, 6, 7, 19]);
    at(2_000, 108);
    at(4_000, 112);
    expect(session.actions.slice(1)).toEqual([
      seat(4),
      { kind: 'write', name: 'CAMERA STATE', value: 5 },
      {
        kind: 'writeTogether',
        writes: [
          { name: 'CAMERA VIEW TYPE AND INDEX:0', value: 5 },
          { name: 'CAMERA VIEW TYPE AND INDEX:1', value: 13 },
        ],
      },
    ]);
    // Passenger window over the engine: the first reading of the new mode writes it again.
    camera([5, 5, 13, 5, 8, 6, 7, 19]);
    expect(session.actions).toHaveLength(5);
    at(100, 142); // over: back to seat 2, as before the sequence
    expect(session.actions.slice(5)).toEqual([
      { kind: 'write', name: 'CAMERA STATE', value: 2 },
      seat(2),
    ]);
    // The view given back is watched too: the cockpit falls back to its last seat, 3.
    camera([2, 1, 2, 5, 8, 6, 7, 19]);
    camera([2, 1, 3, 5, 8, 6, 7, 19]);
    expect(session.actions.slice(7)).toEqual([seat(2), seat(2)]);
    expect(session.camera6dof).toEqual([]);
  });

  it('asks again for a view the simulator dropped while it changed mode', async () => {
    const { transport, session, camera, clock } = await setup();
    const at = (wallMs: number, simSec: number) => {
      clock.advance(wallMs);
      session.push('PLANE ALT ABOVE GROUND', [...pose, simSec]);
    };
    const window13 = {
      kind: 'writeTogether',
      writes: [
        { name: 'CAMERA VIEW TYPE AND INDEX:0', value: 5 },
        { name: 'CAMERA VIEW TYPE AND INDEX:1', value: 13 },
      ],
    };
    await transport.execute({ type: 'camera.travel', plan: 'interiorCuts' });
    at(0, 100);
    camera([2, 1, 1, 5, 8, 6, 7, 19]);
    at(6_000, 106);
    camera([2, 1, 4, 5, 8, 6, 7, 19]);
    at(6_000, 112); // cockpit → fixed cameras: state, then passenger window 13
    expect(session.actions).toHaveLength(4);
    at(100, 112.1); // still the cockpit: the switch is under way, nothing asked again
    expect(session.actions).toHaveLength(4);
    // As logged live: the simulator reads window 13 for a frame (written again, to land with the
    // fallback), then falls back to its own camera 0, above the aircraft (written again at once).
    camera([5, 5, 13, 5, 8, 6, 7, 19]);
    expect(session.actions.slice(4)).toEqual([window13]);
    camera([5, 5, 0, 5, 8, 6, 7, 19]);
    expect(session.actions.slice(5)).toEqual([window13]);
    camera([5, 5, 13, 5, 8, 6, 7, 19]); // shown: nothing to write
    expect(session.actions).toHaveLength(6);
    camera([5, 5, 0, 5, 8, 6, 7, 19]);
    camera([5, 5, 13, 5, 8, 6, 7, 19]);
    camera([5, 5, 0, 5, 8, 6, 7, 19]);
    expect(session.actions).toHaveLength(8); // three times at once, then capped
    camera([5, 5, 13, 5, 8, 6, 7, 19]);
    camera([5, 5, 0, 5, 8, 6, 7, 19]);
    expect(session.actions).toHaveLength(8);
    at(300, 112.4); // the sequence still asks every 300 ms within its grace
    expect(session.actions.slice(8)).toEqual([window13]);
    camera([5, 5, 13, 5, 8, 6, 7, 19]);
    at(400, 112.8);
    at(2_000, 114.8); // shown and settled: the shot holds
    expect(session.actions).toHaveLength(9);
    at(3_300, 118.1); // its full 6 s, then the window over the wing
    expect(session.actions.at(-1)).toEqual({
      ...window13,
      writes: [window13.writes[0], { name: 'CAMERA VIEW TYPE AND INDEX:1', value: 15 }],
    });
  });

  it('holds each view of a sequence for the time the pilot set', async () => {
    const { transport, session, camera, clock } = await setup();
    const at = (wallMs: number, simSec: number) => {
      clock.advance(wallMs);
      session.push('PLANE ALT ABOVE GROUND', [...pose, simSec]);
    };
    await transport.execute({ type: 'camera.travel', plan: 'interiorCuts', holdSec: 10 });
    at(0, 100);
    camera([2, 1, 1, 5, 8, 6, 7, 19]);
    at(6_000, 106); // a 6 s hold would cut here
    expect(session.actions).toHaveLength(1);
    at(4_000, 110);
    expect(session.actions.at(-1)).toEqual({
      kind: 'writeTogether',
      writes: [
        { name: 'CAMERA VIEW TYPE AND INDEX:0', value: 1 },
        { name: 'CAMERA VIEW TYPE AND INDEX:1', value: 4 },
      ],
    });
  });

  it('ends a view sequence without giving the view back when the pilot picks another', async () => {
    const { transport, session, camera, clock } = await setup();
    const at = (wallMs: number, simSec: number) => {
      clock.advance(wallMs);
      session.push('PLANE ALT ABOVE GROUND', [...pose, simSec]);
    };
    await transport.execute({ type: 'camera.travel', plan: 'interiorCuts' });
    at(0, 100);
    camera([2, 1, 1, 5, 8, 6, 7, 19]); // the captain's seat shows
    at(2_000, 102); // settled
    camera([3, 4, 1, 5, 8, 6, 7, 19]); // the pilot picks an external view in the simulator
    at(100, 102.1);
    at(6_000, 108);
    expect(session.actions).toHaveLength(1);
  });

  it('ends without giving the view back when the pilot picks another camera', async () => {
    const { transport, session, camera, frame } = await setup();
    await transport.execute({ type: 'camera.travel', plan: 'gateOrbit' });
    camera(sixDof);
    frame(100);
    camera([4, 0, 0, 5, 8, 6, 7]); // drone
    frame(100);
    frame(100);
    expect(session.camera6dof).toHaveLength(1);
    expect(session.actions).toEqual([]);
  });

  it('gives up when the 6DOF camera never shows', async () => {
    const { transport, session, frame } = await setup();
    await transport.execute({ type: 'camera.travel', plan: 'gateOrbit' });
    frame(100);
    frame(2_000);
    frame(100);
    expect(session.camera6dof).toHaveLength(1);
    expect(session.actions).toEqual([]);
  });

  it('gives the view back on stop, and a picked view just takes over', async () => {
    const { transport, session, camera, frame } = await setup();
    await transport.execute({ type: 'camera.travel', plan: 'gateOrbit' });
    camera(sixDof);
    frame(100);
    await transport.execute({ type: 'camera.stopTravel' });
    // The view goes back on the next frame, after the last placement (it would lose otherwise).
    expect(session.actions).toHaveLength(0);
    frame(100);
    expect(session.actions).toHaveLength(2);
    expect(session.camera6dof).toHaveLength(1);
    frame(100);
    expect(session.camera6dof).toHaveLength(1);

    await transport.execute({ type: 'camera.travel', plan: 'gateOrbit' });
    frame(100);
    await transport.execute({ type: 'camera.setMode', mode: 'showcase' });
    expect(session.actions).toHaveLength(2); // written on the next frame, after the last placement
    frame(100);
    expect(session.camera6dof).toHaveLength(2);
    expect(session.actions.at(-1)).toEqual({ kind: 'write', name: 'CAMERA STATE', value: 9 });
    expect(session.actions).toHaveLength(3);
  });

  it('writes the view anyway when no frame comes after STOP', async () => {
    const connector = new FakeSimConnectConnector();
    const scheduler = new ManualScheduler(new ManualClock(5_000));
    const transport = new SimConnectTransport({
      connector,
      clock: new ManualClock(5_000),
      scheduler,
    });
    await transport.start();
    const session = connector.session;
    session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, [...a32nxCockpitValues(), ...cockpitPilot]);
    await transport.execute({ type: 'camera.travel', plan: 'gateOrbit' });
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, [...a32nxCockpitValues(), ...sixDof]);
    await transport.execute({ type: 'camera.stopTravel' });
    expect(session.actions).toHaveLength(0);
    scheduler.advance(500);
    expect(session.actions).toHaveLength(2);
  });
});
