import { describe, expect, it } from 'vitest';
import {
  AircraftStateService,
  CommandService,
  EventBus,
  type ProviderEvent,
} from '@remote-cockpit/application';
import { ManualClock, ManualScheduler } from '@remote-cockpit/application/testing';
import {
  degreesMagnetic,
  degreesTrue,
  expectedReadback,
  feet,
  feetPerMinute,
  flightPathAngle,
  hectopascals,
  kilohertz,
  knots,
  leverAngle,
  mach,
  percent,
  timestamp,
  trimAngle,
  type AircraftCommand,
  type CockpitState,
  type PositionState,
} from '@remote-cockpit/domain';
import { systemClock, systemScheduler } from '../system-scheduler';
import { applyMockCommand, initialMockCockpit, seededRandom } from './mock-cockpit';
import { MockSimulatorProvider } from './mock-simulator-provider';

const flight: PositionState = {
  position: { lat: 49, lon: 2.5 },
  altitudeMsl: feet(12_000),
  indicatedAltitude: feet(12_000),
  heading: degreesTrue(123.4),
  track: degreesTrue(123.4),
  groundSpeed: knots(300),
  indicatedAirspeed: knots(251.6),
  verticalSpeed: feetPerMinute(1840),
  onGround: false,
};

const start = initialMockCockpit(timestamp(0));

/** Applies the commands in turn and checks each one's read-back. */
function applyAll(commands: readonly AircraftCommand[], from: CockpitState = start): CockpitState {
  let state = from;
  for (const command of commands) {
    const next = applyMockCommand(state, command, flight);
    expect(expectedReadback(command, state)(next), command.type).toBe(true);
    state = next;
  }
  return state;
}

describe('applyMockCommand', () => {
  it('flies the FCU like the aircraft: values, push = managed, pull = selected', () => {
    const state = applyAll([
      { type: 'fcu.pull', knob: 'speed' },
      { type: 'fcu.setSpeed', speed: knots(250) },
      { type: 'fcu.pull', knob: 'heading' },
      { type: 'fcu.setHeading', heading: degreesMagnetic(90) },
      { type: 'fcu.setAltitude', altitude: feet(35_000) },
      { type: 'fcu.pull', knob: 'altitude' },
      { type: 'fcu.pull', knob: 'verticalSpeed' },
      { type: 'fcu.setVerticalSpeed', verticalSpeed: feetPerMinute(-1000) },
      { type: 'fcu.push', knob: 'verticalSpeed' },
      { type: 'fcu.setSpeedUnit', unit: 'mach' },
      { type: 'fcu.setMach', mach: mach(0.79) },
      { type: 'fcu.push', knob: 'speed' },
      { type: 'fcu.push', knob: 'heading' },
      { type: 'fcu.push', knob: 'altitude' },
      { type: 'fcu.setSpeedUnit', unit: 'kt' },
    ]);
    expect(state.autoflight).toMatchObject({
      speedUnit: 'kt',
      speedManaged: true,
      headingManaged: true,
      selectedAltitude: 35_000,
      selectedVerticalSpeed: 0,
    });
  });

  it('switches HDG-V/S / TRK-FPA and the ALT increment', () => {
    const state = applyAll([
      { type: 'fcu.setTrkFpa', on: true },
      { type: 'fcu.setAltitudeIncrement', increment: 100 },
    ]);
    expect(state.autoflight).toMatchObject({ trkFpa: true, altitudeIncrement: 100 });
  });

  it('selects an angle in TRK-FPA mode, and goes back to a vertical speed (#159)', () => {
    const angle = applyAll([
      { type: 'fcu.setTrkFpa', on: true },
      { type: 'fcu.pull', knob: 'verticalSpeed' },
      { type: 'fcu.setFlightPathAngle', flightPathAngle: flightPathAngle(-3) },
    ]);
    expect(angle.autoflight).toMatchObject({
      selectedVerticalSpeed: null,
      selectedFlightPathAngle: -3,
    });
    const level = applyAll([
      { type: 'fcu.setTrkFpa', on: true },
      { type: 'fcu.push', knob: 'verticalSpeed' },
    ]);
    expect(level.autoflight).toMatchObject({
      selectedVerticalSpeed: null,
      selectedFlightPathAngle: 0,
    });
    const back = applyAll([
      { type: 'fcu.setTrkFpa', on: true },
      { type: 'fcu.pull', knob: 'verticalSpeed' },
      { type: 'fcu.setTrkFpa', on: false },
    ]);
    expect(back.autoflight).toMatchObject({
      selectedVerticalSpeed: 1800,
      selectedFlightPathAngle: null,
    });
  });

  it('takes the current flight values when a knob is pulled from managed', () => {
    const pulled = applyAll([
      { type: 'fcu.pull', knob: 'speed' },
      { type: 'fcu.pull', knob: 'heading' },
      { type: 'fcu.pull', knob: 'verticalSpeed' },
    ]);
    expect(pulled.autoflight).toMatchObject({
      selectedSpeed: 252,
      selectedHeading: 123,
      selectedVerticalSpeed: 1800,
    });
  });

  it('engages autoflight modes; LOC and APPR exclude each other', () => {
    const state = applyAll([
      { type: 'autoflight.set', button: 'ap1', on: true },
      { type: 'autoflight.set', button: 'ap2', on: true },
      { type: 'autoflight.set', button: 'athr', on: true },
      { type: 'autoflight.set', button: 'exped', on: true },
      { type: 'autoflight.set', button: 'fd', on: false },
      { type: 'autoflight.set', button: 'loc', on: true },
      { type: 'autoflight.set', button: 'appr', on: true },
    ]);
    expect(state.autoflight).toMatchObject({ autothrust: 'active', loc: false, appr: true });
    expect(
      applyAll([{ type: 'autoflight.set', button: 'loc', on: true }], state).autoflight.appr,
    ).toBe(false);
  });

  it('switches systems: lights, engines, APU, fire, radios, ground', () => {
    const state = applyAll([
      { type: 'lighting.set', light: 'landing', position: 'on' },
      { type: 'engine.master', engine: 1, on: false },
      { type: 'engine.master', engine: 1, on: true },
      { type: 'engine.master', engine: 2, on: false },
      { type: 'engine.mode', mode: 'ignStart' },
      { type: 'apu.master', on: true },
      { type: 'apu.start' },
      { type: 'apu.bleed', on: true },
      { type: 'fire.pushButton', zone: 'apu', released: true },
      { type: 'radio.setStandby', radio: 'com2', frequency: kilohertz(118_700) },
      { type: 'radio.swap', radio: 'com2' },
      { type: 'transponder.setCode', code: '7000' },
      { type: 'ground.parkingBrake', on: true },
      { type: 'door.set', door: 'cargo', open: true },
    ]);
    expect(state.engines.engine1.state).toBe('starting');
    expect(state.engines.engine2.state).toBe('off');
    expect(state.radios.com2.active).toBe(118_700);
    expect(applyAll([{ type: 'apu.master', on: false }], state).apu).toEqual({
      master: false,
      startPushed: false,
      available: false,
      bleed: true,
    });
  });

  it('works the overhead, EFIS, display and brake controls', () => {
    const state = applyAll([
      { type: 'fuel.pump', pump: 'c1', on: false },
      { type: 'adirs.mode', adirs: 'ir2', mode: 'att' },
      { type: 'elec.battery', battery: 'bat2', on: false },
      { type: 'oxygen.crewSupply', on: false },
      { type: 'calls.press', call: 'aft' },
      { type: 'wiper.set', wiper: 'left', speed: 'slow' },
      { type: 'antiIce.set', system: 'eng1', on: true },
      { type: 'antiIce.probeWindowHeat', on: true },
      { type: 'aircond.pack', pack: 'pack2', on: false },
      { type: 'efis.baroMode', side: 'fo', mode: 'std' },
      { type: 'efis.setBaro', side: 'capt', pressure: hectopascals(1009) },
      { type: 'efis.baroUnit', side: 'capt', unit: 'inHg' },
      { type: 'efis.ls', side: 'capt', on: true },
      { type: 'efis.ndMode', side: 'fo', mode: 'plan' },
      { type: 'efis.ndRange', side: 'fo', range: 160 },
      { type: 'efis.navaid', side: 'capt', navaid: 2, mode: 'vor' },
      { type: 'efis.navaid', side: 'capt', navaid: 1, mode: 'adf' },
      { type: 'efis.ndFilter', side: 'capt', filter: 'vord' },
      { type: 'efis.arpt', side: 'capt', on: true },
      { type: 'efis.terrOnNd', side: 'fo', on: true },
      { type: 'radar.mode', mode: 'turb' },
      { type: 'radar.pws', auto: false },
      { type: 'display.brightness', display: 'captNd', brightness: percent(25) },
      { type: 'brakes.autobrake', mode: 'lo' },
      { type: 'brakes.antiskid', on: false },
    ]);
    expect(state.efis.fo.baro).toBeNull();
    expect(state.efis.fo.ndRange).toBe(160);
    expect(state.efis.capt.navaids).toEqual(['adf', 'vor']);
    expect(applyAll([{ type: 'efis.baroMode', side: 'fo', mode: 'qnh' }], state).efis.fo.baro).toBe(
      1013,
    );
    expect(applyAll([{ type: 'ecam.press', button: 'toConfig' }], state).toConfigNormal).toBe(true);
    // A cabin call (FWD, AFT, ALL) latches CABIN READY; the MECH call does not.
    expect(state.cabinReady).toBe(true);
    expect(applyAll([{ type: 'calls.press', call: 'mech' }]).cabinReady).toBe(false);
    const lit = { ...state, masterLights: { warning: true, caution: true } };
    expect(applyAll([{ type: 'master.press', light: 'caution' }], lit).masterLights).toEqual({
      warning: true,
      caution: false,
    });
    // ANN LT TEST lights both and holds them through a press; leaving TEST puts them out.
    const annTest = applyAll(
      [
        { type: 'lighting.set', light: 'annunciator', position: 'test' },
        { type: 'master.press', light: 'caution' },
      ],
      state,
    );
    expect(annTest.masterLights).toEqual({ warning: true, caution: true });
    expect(
      applyAll([{ type: 'lighting.set', light: 'annunciator', position: 'brt' }], annTest)
        .masterLights,
    ).toEqual({ warning: false, caution: false });
    // An ENG FIRE TEST raises MASTER WARN; a press puts it out.
    const fireTest = applyAll([{ type: 'fire.test', zone: 'eng1' }], state);
    expect(fireTest.masterLights).toEqual({ warning: true, caution: false });
    expect(
      applyAll([{ type: 'master.press', light: 'warning' }], fireTest).masterLights.warning,
    ).toBe(false);
    // No ground power unit: the EXT PWR pushbutton does nothing.
    expect(applyMockCommand(start, { type: 'elec.externalPower', on: true }, flight)).toBe(start);
  });

  it('moves the thrust levers, speed brake, flaps and trims', () => {
    const state = applyAll([
      { type: 'thrust.set', angle: leverAngle(35) },
      { type: 'speedbrake.set', handle: percent(50) },
      { type: 'speedbrake.arm', armed: true },
      { type: 'flaps.set', position: '3' },
      { type: 'trim.pitch', angle: trimAngle(1.5) },
      { type: 'trim.rudder', angle: trimAngle(-1) },
    ]);
    expect(state.flightControls.speedbrake).toEqual({ handle: 0, groundSpoilersArmed: true });
    expect(
      applyAll([{ type: 'speedbrake.set', handle: percent(25) }], state).flightControls.speedbrake
        .groundSpoilersArmed,
    ).toBe(false);
  });

  it('moves the gear lever at once, the legs later', () => {
    const up = applyAll([{ type: 'gear.lever', down: false }]);
    expect(up.flightControls.landingGear.leverDown).toBe(false);
    expect(up.flightControls.landingGear.legs.nose).toBe('down');
    expect(applyMockCommand(start, { type: 'gear.lever', down: true }, flight)).toBe(start);
  });

  it('ignores an APU start without the master, and a unit switch to the same unit', () => {
    expect(applyMockCommand(start, { type: 'apu.start' }, flight)).toBe(start);
    expect(applyMockCommand(start, { type: 'fcu.setSpeedUnit', unit: 'kt' }, flight)).toBe(start);
  });

  it('draws reproducible pseudo-random numbers in [0, 1)', () => {
    const a = seededRandom(1);
    const b = seededRandom(1);
    const values = Array.from({ length: 50 }, () => a());
    expect(values).toEqual(Array.from({ length: 50 }, () => b()));
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
  });
});

describe('MockSimulatorProvider commands', () => {
  async function connected() {
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({ clock, scheduler });
    const cockpits: CockpitState[] = [];
    provider.onEvent((event: ProviderEvent) => {
      if (event.type === 'aircraft.cockpitSampled') cockpits.push(event.state);
    });
    await provider.connect();
    return { provider, scheduler, cockpits, latest: () => cockpits.at(-1)! };
  }

  it('brings the GPU and the trucks after a while, the trucks opening their door', async () => {
    const { provider, scheduler, latest } = await connected();
    await provider.execute({ type: 'groundService.toggle', service: 'gpu' });
    await provider.execute({ type: 'groundService.toggle', service: 'catering' });
    scheduler.advance(100);
    expect(latest().overhead.externalPower.available).toBe(false);
    scheduler.advance(5_000);
    expect(latest().overhead.externalPower.available).toBe(true);
    expect(latest().ground.doors.catering).toBe('open');
    await provider.execute({ type: 'groundService.toggle', service: 'gpu' });
    scheduler.advance(5_100);
    expect(latest().overhead.externalPower).toEqual({ available: false, on: false });
  });

  it('drives the tug up, attaches it, follows its factors and sends it away', async () => {
    const { provider, scheduler, latest } = await connected();
    await provider.execute({ type: 'pushback.tug', attached: true });
    scheduler.advance(100);
    expect(latest().ground.pushback).toBe(true);
    expect(latest().ground.tug.status).toBe('inTransit');
    scheduler.advance(3_000);
    expect(latest().ground.tug).toMatchObject({ status: 'attached', systemEnabled: true });
    await provider.execute({ type: 'pushback.speed', factor: -0.4 });
    await provider.execute({ type: 'pushback.steer', factor: 0.3 });
    scheduler.advance(100);
    expect(latest().ground.tug).toMatchObject({ speedFactor: -0.4, steerFactor: 0.3 });
    await provider.execute({ type: 'pushback.tug', attached: false });
    scheduler.advance(100);
    expect(latest().ground.tug).toMatchObject({ status: 'inTransit', speedFactor: 0 });
    scheduler.advance(3_000);
    expect(latest().ground).toMatchObject({ pushback: false, tug: { status: 'none' } });
  });

  it('reacts within 30-100 ms, then finishes slow processes', async () => {
    const { provider, scheduler, latest } = await connected();
    await provider.execute({ type: 'apu.master', on: true });
    await provider.execute({ type: 'door.set', door: 'main', open: true });
    await provider.execute({ type: 'engine.master', engine: 2, on: false });
    scheduler.advance(29);
    expect(latest().apu.master).toBe(false);
    scheduler.advance(71);
    expect(latest().apu.master).toBe(true);
    expect(latest().ground.doors.main).toBe('moving');
    await provider.execute({ type: 'apu.start' });
    await provider.execute({ type: 'engine.master', engine: 2, on: true });
    scheduler.advance(200);
    expect(latest().apu.startPushed).toBe(true);
    expect(latest().engines.engine2.state).toBe('starting');
    scheduler.advance(5_000);
    expect(latest().ground.doors.main).toBe('open');
    expect(latest().engines.engine2.state).toBe('running');
    scheduler.advance(15_000);
    expect(latest().apu).toMatchObject({ available: true, startPushed: false });
  });

  it('moves the flaps and the gear legs live, step by step', async () => {
    const { provider, scheduler, latest } = await connected();
    await provider.execute({ type: 'flaps.set', position: '3' });
    await provider.execute({ type: 'gear.lever', down: false });
    scheduler.advance(100);
    expect(latest().flightControls).toMatchObject({ flaps: '3', flapsSurface: 25 });
    scheduler.advance(1_000);
    const surface = latest().flightControls.flapsSurface;
    expect(surface).toBeGreaterThan(25);
    expect(surface).toBeLessThan(50);
    expect(latest().flightControls.landingGear.legs.left).toBe('transit');
    expect(latest().flightControls.landingGear.extension.nose).toBeLessThan(
      latest().flightControls.landingGear.extension.left,
    );
    scheduler.advance(8_000);
    expect(latest().flightControls.flapsSurface).toBe(50);
    expect(latest().flightControls.landingGear.legs).toEqual({
      nose: 'up',
      left: 'up',
      right: 'up',
    });
  });

  it('releases a CALLS pushbutton after a moment', async () => {
    const { provider, scheduler, latest } = await connected();
    await provider.execute({ type: 'calls.press', call: 'mech' });
    scheduler.advance(100);
    expect(latest().overhead.calls.mech).toBe(true);
    scheduler.advance(500);
    expect(latest().overhead.calls.mech).toBe(false);
  });

  it('puts MASTER WARN out when the FIRE TEST is released', async () => {
    const { provider, scheduler, latest } = await connected();
    await provider.execute({ type: 'fire.test', zone: 'apu' });
    scheduler.advance(100);
    expect(latest().masterLights.warning).toBe(true);
    scheduler.advance(3_000);
    expect(latest().masterLights.warning).toBe(false);
  });

  it('drops reactions still in flight on disconnect', async () => {
    const { provider, scheduler, cockpits } = await connected();
    await provider.execute({ type: 'ground.parkingBrake', on: true });
    const before = cockpits.length;
    await provider.disconnect();
    scheduler.advance(1_000);
    expect(cockpits).toHaveLength(before);
  });
});

/**
 * Phase 7 exit criterion: p95 round trip < 150 ms. Measured end to end with real timers: the
 * command service sends to the Mock provider, which reacts after its simulated SimConnect
 * latency, and the read-back confirms the command.
 */
describe('command round trip against the Mock (real time)', () => {
  it('confirms commands with a p95 round trip under 150 ms', async () => {
    const bus = new EventBus();
    const provider = new MockSimulatorProvider({ clock: systemClock, scheduler: systemScheduler });
    provider.onEvent((event) => {
      bus.publish(event);
    });
    const aircraftState = new AircraftStateService(bus);
    let id = 0;
    const service = new CommandService({
      provider,
      aircraftState,
      eventBus: bus,
      clock: systemClock,
      scheduler: systemScheduler,
      newId: () => String(id++),
    });
    await provider.connect();

    const commands: AircraftCommand[] = [];
    for (let i = 0; i < 15; i += 1)
      commands.push(
        { type: 'fcu.setAltitude', altitude: feet(10_000 + i * 1000) },
        { type: 'lighting.set', light: 'landing', position: i % 2 === 0 ? 'on' : 'off' },
      );
    for (const command of commands) {
      const { id: commandId } = service.submit(command);
      await new Promise<void>((resolve) => {
        const unsubscribe = bus.subscribe('command.statusChanged', ({ execution }) => {
          if (execution.id !== commandId || execution.status === 'pending') return;
          unsubscribe();
          resolve();
        });
      });
    }

    const latency = service.latency();
    service.dispose();
    await provider.disconnect();
    expect(latency.samples).toBe(commands.length);
    expect(latency.p95).toBeLessThan(150);
    console.info(
      `Command round trip vs Mock: p50 ${String(latency.p50)} ms, p95 ${String(latency.p95)} ms, max ${String(latency.max)} ms (${String(latency.samples)} commands)`,
    );
  }, 15_000);
});

describe('mock camera travelling plans', () => {
  it('shows the 6DOF camera while a plan plays, and the pilot seat after STOP', () => {
    const playing = applyMockCommand(start, { type: 'camera.travel', plan: 'highOrbit' }, flight);
    expect(playing.camera).toMatchObject({ mode: 'other', view: null });
    const stopped = applyMockCommand(playing, { type: 'camera.stopTravel' }, flight);
    expect(stopped.camera).toMatchObject({ mode: 'cockpit', view: { type: 'pilot', index: 2 } });
  });
});

describe('mock cameras', () => {
  it('switches modes and views, with read-back', () => {
    const state = applyAll([
      { type: 'camera.setMode', mode: 'drone' },
      { type: 'camera.selectView', view: 'instrument', index: 3 },
      { type: 'camera.reset' },
      { type: 'camera.selectView', view: 'externalQuickview', index: 1 },
      { type: 'camera.setMode', mode: 'cockpit' },
    ]);
    expect(state.camera?.view).toEqual({ type: 'pilot', index: 2 });
    const unread = { ...start, camera: null };
    expect(applyMockCommand(unread, { type: 'camera.setMode', mode: 'drone' }, flight)).toBe(
      unread,
    );
    expect(
      applyMockCommand(unread, { type: 'camera.selectView', view: 'pilot', index: 1 }, flight),
    ).toBe(unread);
  });
});
