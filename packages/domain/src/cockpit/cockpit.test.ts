import { describe, expect, it } from 'vitest';
import { degreesMagnetic, feet, feetPerMinute, knots, timestamp } from '../units';
import {
  commandGuard,
  commandTarget,
  expectedReadback,
  isValidFrequency,
  kilohertz,
  mach,
  milliseconds,
  operationalRejection,
  percentile,
  readbackHint,
  requiredCapability,
  validateCommand,
  type AircraftCommand,
  type CockpitState,
  type OperationalContext,
} from './index';

const cockpit = (overrides: Partial<CockpitState> = {}): CockpitState => ({
  sampledAt: timestamp(0),
  autoflight: {
    speedUnit: 'kt',
    selectedSpeed: null,
    selectedMach: null,
    speedManaged: true,
    selectedHeading: degreesMagnetic(270),
    headingManaged: false,
    selectedAltitude: feet(5000),
    altitudeManaged: false,
    selectedVerticalSpeed: null,
    ap1: false,
    ap2: false,
    autothrust: 'off',
    loc: false,
    appr: false,
    exped: false,
    flightDirector: true,
  },
  lighting: {
    beacon: 'on',
    wing: 'off',
    navLogo: 'on',
    runwayTurnoff: 'off',
    landing: 'retract',
    nose: 'taxi',
    strobe: 'auto',
    seatBelts: 'on',
    noSmoking: 'auto',
    emerExit: 'arm',
  },
  engines: {
    engine1: { master: true, state: 'running' },
    engine2: { master: true, state: 'running' },
    mode: 'norm',
  },
  apu: { master: false, startPushed: false, available: false, bleed: false },
  fire: { eng1: false, eng2: false, apu: false },
  radios: {
    com1: { active: kilohertz(121_800), standby: kilohertz(118_150) },
    com2: { active: kilohertz(121_500), standby: kilohertz(122_800) },
    nav1: { active: kilohertz(108_000), standby: kilohertz(110_300) },
    nav2: { active: kilohertz(108_000), standby: kilohertz(113_850) },
    transponderCode: '2000',
  },
  ground: {
    parkingBrake: false,
    doors: { main: 'closed', catering: 'closed', cargo: 'closed' },
  },
  ...overrides,
});

const onGround = (overrides: Partial<OperationalContext> = {}): OperationalContext => ({
  onGround: true,
  groundSpeed: knots(0),
  cockpit: cockpit(),
  ...overrides,
});

describe('validateCommand', () => {
  it.each<[AircraftCommand, string | null]>([
    [{ type: 'fcu.setSpeed', speed: knots(250) }, null],
    [{ type: 'fcu.setSpeed', speed: knots(99) }, 'FCU_SPD_OUT_OF_RANGE'],
    [{ type: 'fcu.setSpeed', speed: knots(250.5) }, 'FCU_SPD_OUT_OF_RANGE'],
    [{ type: 'fcu.setMach', mach: mach(0.78) }, null],
    [{ type: 'fcu.setMach', mach: mach(1.2) }, 'FCU_MACH_OUT_OF_RANGE'],
    [{ type: 'fcu.setMach', mach: mach(0.785) }, 'FCU_MACH_OUT_OF_RANGE'],
    [{ type: 'fcu.setHeading', heading: degreesMagnetic(359) }, null],
    [{ type: 'fcu.setHeading', heading: degreesMagnetic(12.5) }, 'FCU_HDG_OUT_OF_RANGE'],
    [{ type: 'fcu.setAltitude', altitude: feet(35_000) }, null],
    [{ type: 'fcu.setAltitude', altitude: feet(49_100) }, 'FCU_ALT_OUT_OF_RANGE'],
    [{ type: 'fcu.setAltitude', altitude: feet(35_050) }, 'FCU_ALT_OUT_OF_RANGE'],
    [{ type: 'fcu.setAltitude', altitude: feet(0) }, 'FCU_ALT_OUT_OF_RANGE'],
    [{ type: 'fcu.setVerticalSpeed', verticalSpeed: feetPerMinute(-1500) }, null],
    [{ type: 'fcu.setVerticalSpeed', verticalSpeed: feetPerMinute(6100) }, 'FCU_VS_OUT_OF_RANGE'],
    [{ type: 'fcu.setVerticalSpeed', verticalSpeed: feetPerMinute(150) }, 'FCU_VS_OUT_OF_RANGE'],
    [{ type: 'lighting.set', light: 'strobe', position: 'auto' }, null],
    [{ type: 'lighting.set', light: 'beacon', position: 'auto' }, 'INVALID_LIGHT_POSITION'],
    [{ type: 'radio.setStandby', radio: 'com1', frequency: kilohertz(121_505) }, null],
    [
      { type: 'radio.setStandby', radio: 'com1', frequency: kilohertz(140_000) },
      'INVALID_FREQUENCY',
    ],
    [
      { type: 'radio.setStandby', radio: 'nav1', frequency: kilohertz(110_320) },
      'INVALID_FREQUENCY',
    ],
    [{ type: 'transponder.setCode', code: '7000' }, null],
    [{ type: 'transponder.setCode', code: '7080' }, 'INVALID_SQUAWK'],
    [{ type: 'transponder.setCode', code: '700' }, 'INVALID_SQUAWK'],
    [{ type: 'apu.start' }, null],
  ])('%o → %s', (command, code) => {
    expect(validateCommand(command)?.code ?? null).toBe(code);
  });

  it('knows the 8.33 kHz COM channel names and the NAV grid', () => {
    expect(isValidFrequency('com2', kilohertz(118_005))).toBe(true);
    expect(isValidFrequency('com2', kilohertz(118_020))).toBe(false); // no such channel name
    expect(isValidFrequency('com2', kilohertz(136_990))).toBe(true);
    expect(isValidFrequency('com2', kilohertz(118_001))).toBe(false);
    expect(isValidFrequency('nav2', kilohertz(117_950))).toBe(true);
    expect(isValidFrequency('nav2', kilohertz(118_000))).toBe(false);
    expect(isValidFrequency('nav2', kilohertz(109_500.5))).toBe(false);
  });
});

describe('readbackHint', () => {
  it('explains the usual reason an FCU knob push or altitude does not read back', () => {
    expect(readbackHint({ type: 'fcu.push', knob: 'heading' })).toContain('flight plan');
    expect(readbackHint({ type: 'fcu.push', knob: 'speed' })).toContain('V2');
    expect(readbackHint({ type: 'fcu.setAltitude', altitude: feet(2100) })).toContain('1000');
    expect(readbackHint({ type: 'fcu.push', knob: 'verticalSpeed' })).toBeNull();
    expect(readbackHint({ type: 'apu.start' })).toBeNull();
  });
});

describe('operationalRejection', () => {
  it('refuses A/THR on the ground with no engine running', () => {
    const athr: AircraftCommand = { type: 'autoflight.set', button: 'athr', on: true };
    const engines = {
      engine1: { master: false, state: 'off' },
      engine2: { master: false, state: 'shuttingDown' },
      mode: 'norm',
    } as const;
    const cold = onGround({ cockpit: cockpit({ engines }) });
    expect(operationalRejection(athr, cold)?.code).toBe('NO_ENGINE_RUNNING');
    expect(operationalRejection({ ...athr, on: false }, cold)).toBeNull();
    expect(operationalRejection(athr, { ...cold, onGround: false })).toBeNull();
  });

  it('refuses engaging AP, LOC, APPR and EXPED on the ground, but not FD, A/THR or disengaging', () => {
    for (const button of ['ap1', 'ap2', 'loc', 'appr', 'exped'] as const) {
      const engage: AircraftCommand = { type: 'autoflight.set', button, on: true };
      expect(operationalRejection(engage, onGround())?.code).toBe('NOT_AVAILABLE_ON_GROUND');
      expect(operationalRejection(engage, onGround({ onGround: false }))).toBeNull();
      expect(
        operationalRejection({ type: 'autoflight.set', button, on: false }, onGround()),
      ).toBeNull();
    }
    for (const button of ['fd', 'athr'] as const)
      expect(
        operationalRejection({ type: 'autoflight.set', button, on: true }, onGround()),
      ).toBeNull();
  });

  it('refuses doors in flight, while moving, or while the door travels', () => {
    const door: AircraftCommand = { type: 'door.set', door: 'main', open: true };
    expect(operationalRejection(door, onGround())).toBeNull();
    expect(operationalRejection(door, onGround({ onGround: false }))?.code).toBe(
      'NOT_STOPPED_ON_GROUND',
    );
    expect(operationalRejection(door, onGround({ groundSpeed: knots(3) }))?.code).toBe(
      'NOT_STOPPED_ON_GROUND',
    );
    const moving = cockpit({
      ground: { parkingBrake: true, doors: { main: 'moving', catering: 'closed', cargo: 'open' } },
    });
    expect(operationalRejection(door, onGround({ cockpit: moving }))?.code).toBe('DOOR_MOVING');
  });

  it('refuses an APU start with the master off, and speeds in the wrong unit', () => {
    expect(operationalRejection({ type: 'apu.start' }, onGround())?.code).toBe('APU_MASTER_OFF');
    const machWindow = cockpit({
      autoflight: { ...cockpit().autoflight, speedUnit: 'mach' },
      apu: { master: true, startPushed: false, available: false, bleed: false },
    });
    const context = onGround({ cockpit: machWindow });
    expect(operationalRejection({ type: 'apu.start' }, context)).toBeNull();
    expect(operationalRejection({ type: 'fcu.setSpeed', speed: knots(250) }, context)?.code).toBe(
      'SPEED_MODE_MISMATCH',
    );
    expect(operationalRejection({ type: 'fcu.setMach', mach: mach(0.78) }, context)).toBeNull();
    expect(operationalRejection({ type: 'fcu.setMach', mach: mach(0.78) }, onGround())?.code).toBe(
      'SPEED_MODE_MISMATCH',
    );
    expect(
      operationalRejection({ type: 'fcu.setSpeed', speed: knots(250) }, onGround()),
    ).toBeNull();
  });
});

describe('commandGuard', () => {
  const air = { onGround: false, groundSpeed: knots(450) };
  const ground = { onGround: true, groundSpeed: knots(0) };

  it('guards the engine masters, harder in flight', () => {
    expect(commandGuard({ type: 'engine.master', engine: 1, on: true }, ground)?.severity).toBe(
      'caution',
    );
    expect(commandGuard({ type: 'engine.master', engine: 2, on: false }, ground)?.title).toBe(
      'ENG 2 MASTER OFF',
    );
    expect(commandGuard({ type: 'engine.master', engine: 2, on: false }, air)).toMatchObject({
      severity: 'warning',
      title: 'ENG 2 MASTER OFF IN FLIGHT',
    });
  });

  it('guards fire pushbuttons, APU shutdown, doors and emergency squawks', () => {
    expect(
      commandGuard({ type: 'fire.pushButton', zone: 'eng1', released: true }, air)?.title,
    ).toBe('ENG 1 FIRE PUSH');
    expect(commandGuard({ type: 'fire.pushButton', zone: 'apu', released: true }, air)?.title).toBe(
      'APU FIRE PUSH',
    );
    expect(commandGuard({ type: 'fire.pushButton', zone: 'apu', released: false }, air)).toBeNull();
    expect(commandGuard({ type: 'apu.master', on: false }, ground)?.title).toBe('APU MASTER OFF');
    expect(commandGuard({ type: 'apu.master', on: true }, ground)).toBeNull();
    expect(commandGuard({ type: 'door.set', door: 'cargo', open: true }, ground)?.title).toBe(
      'CARGO DOOR OPEN',
    );
    expect(commandGuard({ type: 'transponder.setCode', code: '7700' }, air)?.severity).toBe(
      'warning',
    );
    expect(commandGuard({ type: 'transponder.setCode', code: '7000' }, air)).toBeNull();
  });

  it('guards the parking brake only while moving', () => {
    const brake: AircraftCommand = { type: 'ground.parkingBrake', on: true };
    expect(commandGuard(brake, ground)).toBeNull();
    expect(commandGuard(brake, { onGround: true, groundSpeed: knots(12) })?.detail).toContain(
      '12 kt',
    );
    expect(
      commandGuard(
        { type: 'ground.parkingBrake', on: false },
        { ...ground, groundSpeed: knots(12) },
      ),
    ).toBeNull();
  });

  it('does not guard routine FCU commands', () => {
    expect(commandGuard({ type: 'fcu.push', knob: 'altitude' }, air)).toBeNull();
  });
});

describe('expectedReadback', () => {
  const base = cockpit();
  const holds = (command: AircraftCommand, state: CockpitState) =>
    expectedReadback(command, base)(state);

  it('confirms FCU values and modes from the windows', () => {
    const a = base.autoflight;
    expect(holds({ type: 'fcu.setAltitude', altitude: feet(5000) }, base)).toBe(true);
    expect(holds({ type: 'fcu.setAltitude', altitude: feet(6000) }, base)).toBe(false);
    const selected = cockpit({ autoflight: { ...a, selectedSpeed: knots(250) } });
    expect(holds({ type: 'fcu.setSpeed', speed: knots(250) }, selected)).toBe(true);
    const machWindow = cockpit({
      autoflight: { ...a, speedUnit: 'mach', selectedMach: mach(0.781) },
    });
    expect(holds({ type: 'fcu.setMach', mach: mach(0.78) }, machWindow)).toBe(true);
    expect(holds({ type: 'fcu.setMach', mach: mach(0.78) }, base)).toBe(false);
    expect(holds({ type: 'fcu.setSpeedUnit', unit: 'mach' }, machWindow)).toBe(true);
    expect(holds({ type: 'fcu.setHeading', heading: degreesMagnetic(270) }, base)).toBe(true);
    expect(holds({ type: 'fcu.push', knob: 'speed' }, base)).toBe(true);
    expect(holds({ type: 'fcu.pull', knob: 'speed' }, base)).toBe(false);
    expect(holds({ type: 'fcu.push', knob: 'heading' }, base)).toBe(false);
    expect(holds({ type: 'fcu.pull', knob: 'heading' }, base)).toBe(true);
    expect(holds({ type: 'fcu.push', knob: 'altitude' }, base)).toBe(false);
    expect(holds({ type: 'fcu.pull', knob: 'altitude' }, base)).toBe(true);
    const levelOff = cockpit({ autoflight: { ...a, selectedVerticalSpeed: feetPerMinute(0) } });
    expect(holds({ type: 'fcu.push', knob: 'verticalSpeed' }, levelOff)).toBe(true);
    expect(holds({ type: 'fcu.pull', knob: 'verticalSpeed' }, base)).toBe(false);
    expect(holds({ type: 'fcu.setVerticalSpeed', verticalSpeed: feetPerMinute(0) }, levelOff)).toBe(
      true,
    );
  });

  it('confirms autoflight pushbuttons from their annunciators', () => {
    const a = base.autoflight;
    const engaged = cockpit({
      autoflight: { ...a, ap1: true, ap2: true, autothrust: 'armed', loc: true, appr: true },
    });
    for (const button of ['ap1', 'ap2', 'athr', 'loc', 'appr'] as const) {
      expect(holds({ type: 'autoflight.set', button, on: true }, engaged)).toBe(true);
      expect(holds({ type: 'autoflight.set', button, on: true }, base)).toBe(false);
    }
    expect(holds({ type: 'autoflight.set', button: 'exped', on: false }, base)).toBe(true);
    expect(holds({ type: 'autoflight.set', button: 'fd', on: true }, base)).toBe(true);
  });

  it('confirms systems switches', () => {
    expect(holds({ type: 'lighting.set', light: 'strobe', position: 'auto' }, base)).toBe(true);
    expect(holds({ type: 'engine.master', engine: 1, on: true }, base)).toBe(true);
    expect(holds({ type: 'engine.master', engine: 2, on: false }, base)).toBe(false);
    expect(holds({ type: 'engine.mode', mode: 'ignStart' }, base)).toBe(false);
    expect(holds({ type: 'apu.master', on: false }, base)).toBe(true);
    expect(holds({ type: 'apu.bleed', on: true }, base)).toBe(false);
    const avail = cockpit({
      apu: { master: true, startPushed: false, available: true, bleed: true },
    });
    expect(holds({ type: 'apu.start' }, avail)).toBe(true);
    expect(holds({ type: 'apu.start' }, base)).toBe(false);
    expect(holds({ type: 'fire.pushButton', zone: 'eng2', released: false }, base)).toBe(true);
    expect(holds({ type: 'ground.parkingBrake', on: true }, base)).toBe(false);
    expect(holds({ type: 'transponder.setCode', code: '2000' }, base)).toBe(true);
  });

  it('confirms a swap against the frequencies before it', () => {
    const swapped = cockpit({
      radios: {
        ...base.radios,
        com1: { active: kilohertz(118_150), standby: kilohertz(121_800) },
      },
    });
    expect(holds({ type: 'radio.swap', radio: 'com1' }, swapped)).toBe(true);
    expect(holds({ type: 'radio.swap', radio: 'com1' }, base)).toBe(false);
    expect(
      holds({ type: 'radio.setStandby', radio: 'nav1', frequency: kilohertz(110_300) }, base),
    ).toBe(true);
  });

  it('confirms a door as soon as it leaves its end position', () => {
    const moving = cockpit({
      ground: { parkingBrake: true, doors: { main: 'moving', catering: 'open', cargo: 'closed' } },
    });
    expect(holds({ type: 'door.set', door: 'main', open: true }, moving)).toBe(true);
    expect(holds({ type: 'door.set', door: 'main', open: true }, base)).toBe(false);
    expect(holds({ type: 'door.set', door: 'catering', open: false }, moving)).toBe(false);
    expect(holds({ type: 'door.set', door: 'cargo', open: false }, moving)).toBe(true);
  });
});

describe('commandTarget and requiredCapability', () => {
  it('names the control each command acts on', () => {
    expect(commandTarget({ type: 'fcu.setMach', mach: mach(0.8) })).toBe('fcu.speed');
    expect(commandTarget({ type: 'fcu.pull', knob: 'heading' })).toBe('fcu.heading.mode');
    expect(commandTarget({ type: 'engine.master', engine: 2, on: true })).toBe('engine2.master');
    expect(commandTarget({ type: 'radio.swap', radio: 'nav2' })).toBe('radio.nav2.swap');
    expect(commandTarget({ type: 'door.set', door: 'cargo', open: true })).toBe('door.cargo');
  });

  it('maps every command group to a capability', () => {
    expect(requiredCapability({ type: 'fcu.push', knob: 'speed' })).toBe('fcu');
    expect(requiredCapability({ type: 'autoflight.set', button: 'ap1', on: true })).toBe(
      'autopilot',
    );
    expect(requiredCapability({ type: 'fire.pushButton', zone: 'apu', released: true })).toBe(
      'apu',
    );
    expect(requiredCapability({ type: 'fire.pushButton', zone: 'eng1', released: true })).toBe(
      'engines',
    );
    expect(requiredCapability({ type: 'ground.parkingBrake', on: true })).toBe('brakes');
    expect(requiredCapability({ type: 'transponder.setCode', code: '1000' })).toBe('radios');
  });
});

describe('percentile and units', () => {
  it('uses the nearest rank', () => {
    const sample = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(sample, 95)).toBe(95);
    expect(percentile(sample, 50)).toBe(50);
    expect(percentile([3, 1, 2], 100)).toBe(3);
    expect(percentile([], 95)).toBeNull();
  });

  it('rejects invalid durations and non-finite values', () => {
    expect(milliseconds(12)).toBe(12);
    expect(() => milliseconds(-1)).toThrow(RangeError);
    expect(() => mach(Number.NaN)).toThrow(RangeError);
    expect(() => kilohertz(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
