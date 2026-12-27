import { describe, expect, it } from 'vitest';
import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  hectopascals,
  kilograms,
  knots,
  timestamp,
  volts,
  celsius,
} from '../units';
import {
  commandGuard,
  commandTarget,
  expectedReadback,
  flapsInTransit,
  flightPathAngle,
  flightPathAngleOf,
  gearLegPosition,
  gearStatus,
  isValidFrequency,
  kilohertz,
  mach,
  milliseconds,
  operationalRejection,
  leverAngle,
  percent,
  percentile,
  trimAngle,
  LIGHT_POSITIONS,
  ECAM_LIGHTS_OFF,
  MASTER_LIGHTS_OFF,
  readbackHint,
  requiredCapability,
  validateCommand,
  type AircraftCommand,
  type CockpitState,
  type GearLegId,
  type GearLegPosition,
  type OperationalContext,
  GEAR_DOWN_LOCKED,
  landingGear,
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
    selectedFlightPathAngle: null,
    ap1: false,
    ap2: false,
    autothrust: 'off',
    loc: false,
    appr: false,
    exped: false,
    flightDirector: true,
    trkFpa: false,
    altitudeIncrement: 1000,
  },
  lighting: {
    beacon: 'on',
    wing: 'off',
    navLogo: 'sys1',
    runwayTurnoff: 'off',
    landing: 'retract',
    nose: 'taxi',
    strobe: 'auto',
    seatBelts: 'on',
    noSmoking: 'auto',
    emerExit: 'arm',
    iceIndStbyCompass: 'off',
    dome: 'dim',
    annunciator: 'brt',
  },
  engines: {
    engine1: { master: true, state: 'running', n1: percent(19.5) },
    engine2: { master: true, state: 'running', n1: percent(19.5) },
    mode: 'norm',
  },
  apu: { master: false, startPushed: false, available: false, bleed: false },
  fire: { eng1: false, eng2: false, apu: false },
  firePanel: {
    guards: { eng1: false, eng2: false, apu: false },
    agentsDischarged: {
      eng1Agent1: false,
      eng1Agent2: false,
      apuAgent: false,
      eng2Agent1: false,
      eng2Agent2: false,
    },
    lights: {
      handles: { eng1: false, eng2: false, apu: false },
      agents: {
        eng1Agent1: { upper: false, lower: false },
        eng1Agent2: { upper: false, lower: false },
        apuAgent: { upper: false, lower: false },
        eng2Agent1: { upper: false, lower: false },
        eng2Agent2: { upper: false, lower: false },
      },
    },
  },
  radios: {
    com1: { active: kilohertz(121_800), standby: kilohertz(118_150) },
    com2: { active: kilohertz(121_500), standby: kilohertz(122_800) },
    nav1: { active: kilohertz(108_000), standby: kilohertz(110_300) },
    nav2: { active: kilohertz(108_000), standby: kilohertz(113_850) },
    transponderCode: '2000',
    atc: { system: 1, mode: 'auto', altReporting: true, ident: false },
    tcas: { mode: 'taRa', traffic: 'all' },
  },
  ground: {
    parkingBrake: false,
    doors: { main: 'closed', catering: 'closed', cargo: 'closed' },
    autobrake: 'off',
    antiskid: true,
    pushback: false,
    tug: { status: 'none', systemEnabled: false, speedFactor: 0, steerFactor: 0 },
  },
  overhead: {
    fuelPumps: { l1: true, l2: true, c1: true, c2: true, r1: true, r2: true },
    fuelCrossfeed: false,
    adirs: { ir1: 'nav', ir2: 'nav', ir3: 'nav' },
    batteries: { bat1: true, bat2: true },
    batteryVoltage: { bat1: volts(28), bat2: volts(27.6) },
    pushbuttons: {
      gen1: true,
      gen2: true,
      apuGen: true,
      busTie: true,
      acEssFeed: true,
      commercial: true,
      galyCab: true,
      hydEng1Pump: true,
      hydEng2Pump: true,
      hydBlueElecPump: true,
      hydYellowElecPump: true,
      hydPtu: true,
      fuelModeSel: true,
      adirsIr1: true,
      adirsIr2: true,
      adirsIr3: true,
      adirsAdr1: true,
      adirsAdr2: true,
      adirsAdr3: true,
      engBleed1: true,
      engBleed2: true,
      hotAir: true,
      ramAir: true,
    },
    lights: {
      batteries: { bat1: { upper: false, lower: false }, bat2: { upper: false, lower: false } },
      fuelPumps: {
        l1: { upper: false, lower: false },
        l2: { upper: false, lower: false },
        c1: { upper: false, lower: false },
        c2: { upper: false, lower: false },
        r1: { upper: false, lower: false },
        r2: { upper: false, lower: false },
      },
      crossfeed: { upper: false, lower: false },
      externalPower: { upper: false, lower: false },
      packs: { pack1: { upper: false, lower: false }, pack2: { upper: false, lower: false } },
      antiIce: {
        wing: { upper: false, lower: false },
        eng1: { upper: false, lower: false },
        eng2: { upper: false, lower: false },
      },
      probeWindowHeat: { upper: false, lower: false },
      crewOxygen: { upper: false, lower: false },
      pressModeSel: { upper: false, lower: false },
      ditching: { upper: false, lower: false },
      pushbuttons: {
        gen1: { upper: false, lower: false },
        gen2: { upper: false, lower: false },
        apuGen: { upper: false, lower: false },
        busTie: { upper: false, lower: false },
        acEssFeed: { upper: false, lower: false },
        commercial: { upper: false, lower: false },
        galyCab: { upper: false, lower: false },
        hydEng1Pump: { upper: false, lower: false },
        hydEng2Pump: { upper: false, lower: false },
        hydBlueElecPump: { upper: false, lower: false },
        hydYellowElecPump: { upper: false, lower: false },
        hydPtu: { upper: false, lower: false },
        fuelModeSel: { upper: false, lower: false },
        adirsIr1: { upper: false, lower: false },
        adirsIr2: { upper: false, lower: false },
        adirsIr3: { upper: false, lower: false },
        adirsAdr1: { upper: false, lower: false },
        adirsAdr2: { upper: false, lower: false },
        adirsAdr3: { upper: false, lower: false },
        engBleed1: { upper: false, lower: false },
        engBleed2: { upper: false, lower: false },
        hotAir: { upper: false, lower: false },
        ramAir: { upper: false, lower: false },
        idg1: { upper: false, lower: false },
        idg2: { upper: false, lower: false },
        adirsOnBat: { upper: false, lower: false },
        apuBleed: { upper: false, lower: false },
      },
    },
    externalPower: { available: false, on: false },
    crewOxygen: true,
    calls: { mech: false, all: false, fwd: false, aft: false },
    wipers: { left: 'off', right: 'off' },
    antiIce: { wing: false, eng1: false, eng2: false },
    probeWindowHeat: false,
    packs: { pack1: true, pack2: true },
    airCond: {
      packFlow: 'norm',
      xBleed: 'auto',
      zoneTemps: { cockpit: celsius(24), fwdCabin: celsius(24), aftCabin: celsius(24) },
    },
    cabinPressure: { modeSelAuto: true, landingElevation: null, manVs: null, ditching: false },
  },
  efis: {
    capt: {
      baroMode: 'qnh',
      baroUnit: 'hPa',
      baro: hectopascals(1013),
      ls: false,
      ndMode: 'arc',
      ndRange: 40,
      navaids: ['off', 'off'],
      ndFilter: 'none',
      arpt: false,
      terrOnNd: false,
    },
    fo: {
      baroMode: 'std',
      baroUnit: 'hPa',
      baro: null,
      ls: false,
      ndMode: 'arc',
      ndRange: 40,
      navaids: ['off', 'off'],
      ndFilter: 'none',
      arpt: false,
      terrOnNd: false,
    },
  },
  radar: { sys: 'sys1', mode: 'wx', gcs: true, multiscan: true, pws: true },
  displays: {
    captPfd: percent(100),
    captNd: percent(100),
    foPfd: percent(100),
    foNd: percent(100),
    ecamUpper: percent(100),
    ecamLower: percent(100),
  },
  panelLights: {
    floodMainPanel: percent(50),
    integMainPanel: percent(50),
    floodPedestal: percent(50),
    ovhdInteg: percent(50),
  },
  ecamLights: ECAM_LIGHTS_OFF,
  toConfigNormal: false,
  cabinReady: false,
  masterLights: MASTER_LIGHTS_OFF,
  flightControls: {
    thrustLevers: { lever1: leverAngle(0), lever2: leverAngle(0) },
    speedbrake: { handle: percent(0), groundSpoilersArmed: false },
    flaps: '0',
    flapsSurface: percent(0),
    pitchTrim: trimAngle(0),
    rudderTrim: trimAngle(0),
    landingGear: GEAR_DOWN_LOCKED,
  },
  loading: null,
  simQnh: hectopascals(1018),
  camera: {
    mode: 'cockpit',
    view: { type: 'pilot', index: 2 },
    viewCounts: { pilot: 5, instrument: 8, quickview: 8, externalQuickview: 8, fixed: 0 },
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
    [{ type: 'fcu.setFlightPathAngle', flightPathAngle: flightPathAngle(-2.9) }, null],
    [{ type: 'fcu.setFlightPathAngle', flightPathAngle: flightPathAngle(9.9) }, null],
    [
      { type: 'fcu.setFlightPathAngle', flightPathAngle: flightPathAngle(10) },
      'FCU_FPA_OUT_OF_RANGE',
    ],
    [
      { type: 'fcu.setFlightPathAngle', flightPathAngle: flightPathAngle(1.25) },
      'FCU_FPA_OUT_OF_RANGE',
    ],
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

describe('landing gear', () => {
  const gear = (legs: Readonly<Record<GearLegId, GearLegPosition>>) => ({ leverDown: true, legs });

  it('sums the legs up: all down, all up, or in transit', () => {
    expect(gearStatus(gear({ nose: 'down', left: 'down', right: 'down' }))).toBe('down');
    expect(gearStatus(gear({ nose: 'up', left: 'up', right: 'up' }))).toBe('up');
    expect(gearStatus(gear({ nose: 'down', left: 'transit', right: 'down' }))).toBe('transit');
    expect(gearStatus(gear({ nose: 'up', left: 'down', right: 'up' }))).toBe('transit');
  });

  it('tells flaps travelling from flaps in position (CONF 1 with or without slats-only)', () => {
    expect(flapsInTransit({ flaps: '0', flapsSurface: 0 })).toBe(false);
    expect(flapsInTransit({ flaps: '1', flapsSurface: 0 })).toBe(false);
    expect(flapsInTransit({ flaps: '1', flapsSurface: 25 })).toBe(false);
    expect(flapsInTransit({ flaps: '2', flapsSurface: 30 })).toBe(true);
    expect(flapsInTransit({ flaps: 'full', flapsSurface: 99 })).toBe(false);
  });

  it('reads a leg extension as locked only at its ends', () => {
    expect(gearLegPosition(1)).toBe('down');
    expect(gearLegPosition(0)).toBe('up');
    expect(gearLegPosition(0.5)).toBe('transit');
  });

  it('refuses to raise the gear on the ground, and confirms the lever', () => {
    const up: AircraftCommand = { type: 'gear.lever', down: false };
    const parked = onGround({ cockpit: cockpit({}) });
    expect(operationalRejection(up, parked)?.code).toBe('NOT_AVAILABLE_ON_GROUND');
    expect(operationalRejection(up, { ...parked, onGround: false })).toBeNull();
    expect(operationalRejection({ ...up, down: true }, parked)).toBeNull();
    expect(validateCommand(up)).toBeNull();
    expect(commandGuard(up, parked)).toBeNull();
    expect(commandTarget(up)).toBe('gear.lever');
    expect(requiredCapability(up)).toBe('flightControls');
  });
});

describe('operationalRejection', () => {
  it('refuses A/THR on the ground with no engine running', () => {
    const athr: AircraftCommand = { type: 'autoflight.set', button: 'athr', on: true };
    const engines = {
      engine1: { master: false, state: 'off', n1: percent(0) },
      engine2: { master: false, state: 'shuttingDown', n1: percent(0) },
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
      ground: {
        ...cockpit().ground,
        parkingBrake: true,
        doors: { main: 'moving', catering: 'closed', cargo: 'open' },
      },
    });
    expect(operationalRejection(door, onGround({ cockpit: moving }))?.code).toBe('DOOR_MOVING');
  });

  it('calls ground services only when stopped on the ground, without the pushback tug', () => {
    const gpu: AircraftCommand = { type: 'groundService.toggle', service: 'gpu' };
    expect(validateCommand(gpu)).toBeNull();
    expect(operationalRejection(gpu, onGround())).toBeNull();
    expect(operationalRejection(gpu, onGround({ onGround: false }))?.code).toBe(
      'NOT_STOPPED_ON_GROUND',
    );
    expect(operationalRejection(gpu, onGround({ groundSpeed: knots(3) }))?.code).toBe(
      'NOT_STOPPED_ON_GROUND',
    );
    const pushing = cockpit({ ground: { ...cockpit().ground, pushback: true } });
    expect(operationalRejection(gpu, onGround({ cockpit: pushing }))?.code).toBe(
      'PUSHBACK_ATTACHED',
    );
    expect(commandGuard(gpu, onGround())).toBeNull();
    // A request the simulator does not report: confirmed once taken.
    expect(expectedReadback(gpu, cockpit())(cockpit())).toBe(true);
    expect(readbackHint(gpu)).toBeNull();
  });

  it('calls the pushback tug only when stopped on the ground, and drives it only once attached', () => {
    const call: AircraftCommand = { type: 'pushback.tug', attached: true };
    const release: AircraftCommand = { type: 'pushback.tug', attached: false };
    const speed: AircraftCommand = { type: 'pushback.speed', factor: -0.4 };
    const steer: AircraftCommand = { type: 'pushback.steer', factor: 0.25 };
    expect(operationalRejection(call, onGround())).toBeNull();
    expect(operationalRejection(call, onGround({ groundSpeed: knots(3) }))?.code).toBe(
      'NOT_STOPPED_ON_GROUND',
    );
    expect(operationalRejection(release, onGround({ groundSpeed: knots(3) }))).toBeNull();
    expect(operationalRejection(call, onGround({ onGround: false }))?.code).toBe('NOT_ON_GROUND');
    expect(operationalRejection(speed, onGround())?.code).toBe('TUG_NOT_ATTACHED');
    expect(operationalRejection(steer, onGround({ onGround: false }))?.code).toBe('NOT_ON_GROUND');
    const attached = cockpit({
      ground: {
        ...cockpit().ground,
        pushback: true,
        tug: { status: 'attached', systemEnabled: true, speedFactor: 0, steerFactor: 0 },
      },
    });
    expect(operationalRejection(speed, onGround({ cockpit: attached }))).toBeNull();
    expect(operationalRejection(steer, onGround({ cockpit: attached }))).toBeNull();
    expect(commandGuard(speed, onGround({ cockpit: attached }))).toBeNull();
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

  it('guards RAM AIR, which sits under a guard, both ways', () => {
    expect(
      commandGuard({ type: 'overhead.pushbutton', button: 'ramAir', on: false }, air),
    ).toMatchObject({ severity: 'caution', title: 'RAM AIR ON' });
    expect(
      commandGuard({ type: 'overhead.pushbutton', button: 'ramAir', on: true }, ground)?.title,
    ).toBe('RAM AIR OFF');
    expect(
      commandGuard({ type: 'overhead.pushbutton', button: 'hotAir', on: false }, air),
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
    expect(holds({ type: 'fcu.setTrkFpa', on: false }, base)).toBe(true);
    expect(holds({ type: 'fcu.setTrkFpa', on: true }, base)).toBe(false);
    expect(holds({ type: 'fcu.setAltitudeIncrement', increment: 1000 }, base)).toBe(true);
    expect(holds({ type: 'fcu.setAltitudeIncrement', increment: 100 }, base)).toBe(false);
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

  it('confirms the V/S knob on the flight path angle in TRK-FPA mode', () => {
    const fpa = (value: number | null) =>
      cockpit({
        autoflight: {
          ...cockpit().autoflight,
          trkFpa: true,
          selectedFlightPathAngle: value === null ? null : flightPathAngle(value),
        },
      });
    const set = { type: 'fcu.setFlightPathAngle', flightPathAngle: flightPathAngle(-3) } as const;
    expect(holds(set, fpa(-3))).toBe(true);
    expect(holds(set, fpa(-2.9))).toBe(false);
    expect(holds({ type: 'fcu.pull', knob: 'verticalSpeed' }, fpa(-3))).toBe(true);
    expect(holds({ type: 'fcu.pull', knob: 'verticalSpeed' }, fpa(null))).toBe(false);
    expect(holds({ type: 'fcu.push', knob: 'verticalSpeed' }, fpa(0))).toBe(true);
    expect(holds({ type: 'fcu.push', knob: 'verticalSpeed' }, fpa(-3))).toBe(false);
  });

  it('computes the flight path angle flown, none when too slow', () => {
    expect(flightPathAngleOf(feetPerMinute(-743), knots(140))).toBe(-3);
    expect(flightPathAngleOf(feetPerMinute(0), knots(140))).toBe(0);
    expect(flightPathAngleOf(feetPerMinute(100), knots(10))).toBeNull();
  });

  it('refuses a V/S in TRK-FPA mode and an angle in HDG-V/S mode', () => {
    const vs = { type: 'fcu.setVerticalSpeed', verticalSpeed: feetPerMinute(500) } as const;
    const fpa = { type: 'fcu.setFlightPathAngle', flightPathAngle: flightPathAngle(1) } as const;
    const inMode = (trkFpa: boolean) => ({
      onGround: false,
      groundSpeed: knots(250),
      cockpit: cockpit({ autoflight: { ...cockpit().autoflight, trkFpa } }),
    });
    expect(operationalRejection(vs, inMode(false))).toBeNull();
    expect(operationalRejection(fpa, inMode(true))).toBeNull();
    expect(operationalRejection(vs, inMode(true))?.code).toBe('VERTICAL_MODE_MISMATCH');
    expect(operationalRejection(fpa, inMode(false))?.code).toBe('VERTICAL_MODE_MISMATCH');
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
      ground: {
        ...cockpit().ground,
        parkingBrake: true,
        doors: { main: 'moving', catering: 'open', cargo: 'closed' },
      },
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
    expect(commandTarget({ type: 'groundService.toggle', service: 'jetway' })).toBe(
      'groundService.jetway',
    );
    expect(requiredCapability({ type: 'groundService.toggle', service: 'catering' })).toBe(
      'groundServices',
    );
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

describe('overhead, EFIS and brake commands', () => {
  const base = cockpit();
  const holds = (command: AircraftCommand, state: CockpitState) =>
    expectedReadback(command, base)(state);
  const airborne = { onGround: false, groundSpeed: knots(250) };
  const parked = { onGround: true, groundSpeed: knots(0) };
  const baro = (hpa: number, side: 'capt' | 'fo' = 'capt'): AircraftCommand => ({
    type: 'efis.setBaro',
    side,
    pressure: hectopascals(hpa),
  });

  it('validates the baro reference and the display brightness', () => {
    expect(validateCommand(baro(1013))).toBeNull();
    expect(validateCommand(baro(744))?.code).toBe('BARO_OUT_OF_RANGE');
    expect(validateCommand(baro(1101))?.code).toBe('BARO_OUT_OF_RANGE');
    const bright = (value: number): AircraftCommand => ({
      type: 'display.brightness',
      display: 'captPfd',
      brightness: percent(value),
    });
    expect(validateCommand(bright(0))).toBeNull();
    expect(validateCommand(bright(100))).toBeNull();
    expect(validateCommand(bright(101))?.code).toBe('BRIGHTNESS_OUT_OF_RANGE');
    expect(validateCommand(bright(50.5))?.code).toBe('BRIGHTNESS_OUT_OF_RANGE');
    expect(validateCommand({ type: 'calls.press', call: 'mech' })).toBeNull();
  });

  it('refuses a baro reference on STD and external power with no ground unit', () => {
    expect(operationalRejection(baro(1013, 'fo'), onGround())?.code).toBe('BARO_STD');
    expect(operationalRejection(baro(1013), onGround())).toBeNull();
    const extPwr: AircraftCommand = { type: 'elec.externalPower', on: true };
    expect(operationalRejection(extPwr, onGround())?.code).toBe('EXT_PWR_NOT_AVAILABLE');
    expect(operationalRejection({ type: 'elec.externalPower', on: false }, onGround())).toBeNull();
    const gpu = cockpit({
      overhead: { ...base.overhead, externalPower: { available: true, on: false } },
    });
    expect(operationalRejection(extPwr, onGround({ cockpit: gpu }))).toBeNull();
  });

  it('guards the ADIRS and batteries in flight only', () => {
    const off: AircraftCommand = { type: 'adirs.mode', adirs: 'ir2', mode: 'off' };
    expect(commandGuard(off, parked)).toBeNull();
    expect(commandGuard(off, airborne)).toMatchObject({
      severity: 'warning',
      title: 'IR 2 OFF IN FLIGHT',
    });
    expect(commandGuard({ ...off, mode: 'att' }, airborne)?.severity).toBe('caution');
    expect(commandGuard({ ...off, mode: 'nav' }, airborne)).toBeNull();
    const bat: AircraftCommand = { type: 'elec.battery', battery: 'bat1', on: false };
    expect(commandGuard(bat, parked)).toBeNull();
    expect(commandGuard(bat, airborne)?.title).toBe('BAT 1 OFF IN FLIGHT');
    expect(commandGuard({ ...bat, on: true }, airborne)).toBeNull();
    expect(commandGuard({ type: 'fuel.pump', pump: 'l1', on: false }, airborne)).toBeNull();
  });

  it('confirms overhead switches from the aircraft', () => {
    const changed = cockpit({
      overhead: {
        ...base.overhead,
        fuelPumps: { ...base.overhead.fuelPumps, c2: false },
        adirs: { ...base.overhead.adirs, ir3: 'att' },
        calls: { ...base.overhead.calls, fwd: true },
        wipers: { left: 'fast', right: 'off' },
        antiIce: { wing: true, eng1: false, eng2: false },
        probeWindowHeat: true,
        packs: { pack1: false, pack2: true },
        airCond: {
          packFlow: 'norm',
          xBleed: 'auto',
          zoneTemps: { cockpit: celsius(24), fwdCabin: celsius(24), aftCabin: celsius(24) },
        },
        crewOxygen: false,
        batteries: { bat1: false, bat2: true },
        batteryVoltage: { bat1: volts(28), bat2: volts(27.6) },
        pushbuttons: {
          gen1: true,
          gen2: true,
          apuGen: true,
          busTie: true,
          acEssFeed: true,
          commercial: true,
          galyCab: true,
          hydEng1Pump: true,
          hydEng2Pump: true,
          hydBlueElecPump: true,
          hydYellowElecPump: true,
          hydPtu: true,
          fuelModeSel: true,
          adirsIr1: true,
          adirsIr2: true,
          adirsIr3: true,
          adirsAdr1: true,
          adirsAdr2: true,
          adirsAdr3: true,
          engBleed1: true,
          engBleed2: true,
          hotAir: true,
          ramAir: true,
        },
        lights: {
          batteries: { bat1: { upper: false, lower: false }, bat2: { upper: false, lower: false } },
          fuelPumps: {
            l1: { upper: false, lower: false },
            l2: { upper: false, lower: false },
            c1: { upper: false, lower: false },
            c2: { upper: false, lower: false },
            r1: { upper: false, lower: false },
            r2: { upper: false, lower: false },
          },
          crossfeed: { upper: false, lower: false },
          externalPower: { upper: false, lower: false },
          packs: { pack1: { upper: false, lower: false }, pack2: { upper: false, lower: false } },
          antiIce: {
            wing: { upper: false, lower: false },
            eng1: { upper: false, lower: false },
            eng2: { upper: false, lower: false },
          },
          probeWindowHeat: { upper: false, lower: false },
          crewOxygen: { upper: false, lower: false },
          pressModeSel: { upper: false, lower: false },
          ditching: { upper: false, lower: false },
          pushbuttons: {
            gen1: { upper: false, lower: false },
            gen2: { upper: false, lower: false },
            apuGen: { upper: false, lower: false },
            busTie: { upper: false, lower: false },
            acEssFeed: { upper: false, lower: false },
            commercial: { upper: false, lower: false },
            galyCab: { upper: false, lower: false },
            hydEng1Pump: { upper: false, lower: false },
            hydEng2Pump: { upper: false, lower: false },
            hydBlueElecPump: { upper: false, lower: false },
            hydYellowElecPump: { upper: false, lower: false },
            hydPtu: { upper: false, lower: false },
            fuelModeSel: { upper: false, lower: false },
            adirsIr1: { upper: false, lower: false },
            adirsIr2: { upper: false, lower: false },
            adirsIr3: { upper: false, lower: false },
            adirsAdr1: { upper: false, lower: false },
            adirsAdr2: { upper: false, lower: false },
            adirsAdr3: { upper: false, lower: false },
            engBleed1: { upper: false, lower: false },
            engBleed2: { upper: false, lower: false },
            hotAir: { upper: false, lower: false },
            ramAir: { upper: false, lower: false },
            idg1: { upper: false, lower: false },
            idg2: { upper: false, lower: false },
            adirsOnBat: { upper: false, lower: false },
            apuBleed: { upper: false, lower: false },
          },
        },
        externalPower: { available: true, on: true },
      },
    });
    const commands: AircraftCommand[] = [
      { type: 'fuel.pump', pump: 'c2', on: false },
      { type: 'adirs.mode', adirs: 'ir3', mode: 'att' },
      { type: 'calls.press', call: 'fwd' },
      { type: 'wiper.set', wiper: 'left', speed: 'fast' },
      { type: 'antiIce.set', system: 'wing', on: true },
      { type: 'antiIce.probeWindowHeat', on: true },
      { type: 'aircond.pack', pack: 'pack1', on: false },
      { type: 'oxygen.crewSupply', on: false },
      { type: 'elec.battery', battery: 'bat1', on: false },
      { type: 'elec.externalPower', on: true },
    ];
    for (const command of commands) {
      expect(holds(command, base)).toBe(false);
      expect(holds(command, changed)).toBe(true);
    }
  });

  it('confirms EFIS, display and brake commands within the window rounding', () => {
    const inHg = cockpit({
      efis: {
        ...base.efis,
        capt: { ...base.efis.capt, baroUnit: 'inHg', baro: hectopascals(1013.21) },
      },
    });
    expect(holds(baro(1013), inHg)).toBe(true);
    expect(holds(baro(1014), inHg)).toBe(false);
    expect(holds(baro(1013, 'fo'), base)).toBe(false);
    expect(holds({ type: 'efis.baroUnit', side: 'capt', unit: 'inHg' }, inHg)).toBe(true);
    expect(holds({ type: 'efis.baroMode', side: 'fo', mode: 'std' }, base)).toBe(true);
    expect(holds({ type: 'efis.baroMode', side: 'fo', mode: 'qnh' }, base)).toBe(false);
    expect(holds({ type: 'efis.ls', side: 'capt', on: false }, base)).toBe(true);
    expect(holds({ type: 'efis.ndMode', side: 'fo', mode: 'arc' }, base)).toBe(true);
    expect(holds({ type: 'efis.ndMode', side: 'fo', mode: 'plan' }, base)).toBe(false);
    expect(holds({ type: 'efis.ndRange', side: 'fo', range: 40 }, base)).toBe(true);
    expect(holds({ type: 'efis.ndRange', side: 'fo', range: 80 }, base)).toBe(false);
    expect(holds({ type: 'efis.navaid', side: 'fo', navaid: 2, mode: 'off' }, base)).toBe(true);
    expect(holds({ type: 'efis.navaid', side: 'fo', navaid: 1, mode: 'vor' }, base)).toBe(false);
    expect(holds({ type: 'efis.ndFilter', side: 'fo', filter: 'none' }, base)).toBe(true);
    expect(holds({ type: 'efis.ndFilter', side: 'fo', filter: 'wpt' }, base)).toBe(false);
    expect(holds({ type: 'efis.arpt', side: 'fo', on: false }, base)).toBe(true);
    expect(holds({ type: 'efis.terrOnNd', side: 'fo', on: false }, base)).toBe(true);
    expect(holds({ type: 'radar.mode', mode: 'wx' }, base)).toBe(true);
    expect(holds({ type: 'radar.gcs', auto: false }, base)).toBe(false);
    const bright = (value: number): AircraftCommand => ({
      type: 'display.brightness',
      display: 'ecamLower',
      brightness: percent(value),
    });
    expect(holds(bright(100), base)).toBe(true);
    expect(holds(bright(50), base)).toBe(false);
    expect(holds({ type: 'brakes.autobrake', mode: 'off' }, base)).toBe(true);
    expect(holds({ type: 'brakes.autobrake', mode: 'max' }, base)).toBe(false);
    expect(holds({ type: 'brakes.antiskid', on: true }, base)).toBe(true);
    expect(readbackHint({ type: 'brakes.autobrake', mode: 'lo' })).toMatch(/hydraulic/);
    expect(readbackHint(baro(1013))).toMatch(/inHg/);
    expect(readbackHint({ type: 'calls.press', call: 'all' })).toBeNull();
  });

  it('names targets and capabilities for the new controls', () => {
    expect(commandTarget({ type: 'efis.ls', side: 'fo', on: true })).toBe('efis.fo.ls');
    expect(commandTarget({ type: 'fuel.pump', pump: 'r2', on: true })).toBe('fuel.r2');
    expect(commandTarget({ type: 'calls.press', call: 'aft' })).toBe('calls.aft');
    expect(requiredCapability({ type: 'fuel.pump', pump: 'r2', on: true })).toBe('fuelSystem');
    expect(requiredCapability({ type: 'elec.externalPower', on: true })).toBe('elecSystem');
    expect(requiredCapability({ type: 'aircond.pack', pack: 'pack1', on: true })).toBe(
      'bleedSystem',
    );
    expect(requiredCapability({ type: 'wiper.set', wiper: 'left', speed: 'slow' })).toBe(
      'overhead',
    );
    expect(requiredCapability({ type: 'efis.ndMode', side: 'capt', mode: 'plan' })).toBe('efis');
    expect(requiredCapability({ type: 'brakes.autobrake', mode: 'med' })).toBe('brakes');
  });
});

describe('flight controls', () => {
  const base = cockpit();
  const airborne = { onGround: false, groundSpeed: knots(250) };
  const parked = { onGround: true, groundSpeed: knots(0) };
  const thrust = (angle: number): AircraftCommand => ({
    type: 'thrust.set',
    angle: leverAngle(angle),
  });
  const holds = (command: AircraftCommand, state: CockpitState, before = base) =>
    expectedReadback(command, before)(state);
  const withControls = (patch: Partial<CockpitState['flightControls']>) =>
    cockpit({ flightControls: { ...base.flightControls, ...patch } });

  it('gives NAV & LOGO its three positions', () => {
    expect(LIGHT_POSITIONS.navLogo).toEqual(['off', 'sys1', 'sys2']);
    expect(validateCommand({ type: 'lighting.set', light: 'navLogo', position: 'on' })?.code).toBe(
      'INVALID_LIGHT_POSITION',
    );
    expect(
      validateCommand({ type: 'lighting.set', light: 'navLogo', position: 'sys2' }),
    ).toBeNull();
  });

  it('validates lever angles, speed brake and trim ranges', () => {
    expect(validateCommand(thrust(45))).toBeNull();
    expect(validateCommand(thrust(-20))).toBeNull();
    expect(validateCommand(thrust(46))?.code).toBe('TLA_OUT_OF_RANGE');
    expect(validateCommand({ type: 'speedbrake.set', handle: percent(101) })?.code).toBe(
      'SPEEDBRAKE_OUT_OF_RANGE',
    );
    expect(validateCommand({ type: 'trim.pitch', angle: trimAngle(13.5) })).toBeNull();
    expect(validateCommand({ type: 'trim.pitch', angle: trimAngle(-4.5) })?.code).toBe(
      'TRIM_OUT_OF_RANGE',
    );
    expect(validateCommand({ type: 'trim.rudder', angle: trimAngle(-21) })?.code).toBe(
      'TRIM_OUT_OF_RANGE',
    );
  });

  it('refuses reverse in flight or on one lever, and never asks to confirm thrust', () => {
    expect(operationalRejection(thrust(-6), onGround({ onGround: false }))?.code).toBe(
      'REVERSE_IN_FLIGHT',
    );
    expect(operationalRejection(thrust(-20), onGround())).toBeNull();
    expect(operationalRejection(thrust(25), onGround({ onGround: false }))).toBeNull();
    expect(commandGuard(thrust(35), parked)).toBeNull();
    expect(commandGuard(thrust(45), airborne)).toBeNull();
    const one = (angle: number): AircraftCommand => ({
      type: 'thrust.set',
      angle: leverAngle(angle),
      lever: 2,
    });
    expect(validateCommand(one(-6))?.code).toBe('REVERSE_BOTH_LEVERS');
    expect(validateCommand(one(25))).toBeNull();
    expect(commandTarget(one(25))).toBe('thrust.lever2');
    const split = withControls({
      thrustLevers: { lever1: leverAngle(0), lever2: leverAngle(25) },
    });
    expect(holds(one(25), split)).toBe(true);
    expect(holds(thrust(25), split)).toBe(false);
  });

  it('confirms levers, speed brake and flaps from the read-back', () => {
    const climb = withControls({
      thrustLevers: { lever1: leverAngle(25.2), lever2: leverAngle(24.9) },
    });
    expect(holds(thrust(25), climb)).toBe(true);
    expect(
      holds(
        thrust(25),
        withControls({ thrustLevers: { lever1: leverAngle(25), lever2: leverAngle(0) } }),
      ),
    ).toBe(false);
    const half = withControls({ speedbrake: { handle: percent(49), groundSpoilersArmed: false } });
    expect(holds({ type: 'speedbrake.set', handle: percent(50) }, half)).toBe(true);
    const armed = withControls({ speedbrake: { handle: percent(0), groundSpoilersArmed: true } });
    expect(holds({ type: 'speedbrake.arm', armed: true }, armed)).toBe(true);
    expect(holds({ type: 'flaps.set', position: 'full' }, withControls({ flaps: 'full' }))).toBe(
      true,
    );
    expect(holds({ type: 'flaps.set', position: '2' }, base)).toBe(false);
    const gearUp = withControls({
      landingGear: landingGear(false, { nose: 50, left: 50, right: 50 }),
    });
    expect(holds({ type: 'gear.lever', down: false }, gearUp)).toBe(true);
    expect(holds({ type: 'gear.lever', down: false }, base)).toBe(false);
  });

  it('confirms a trim once it moves towards the target', () => {
    const pitch: AircraftCommand = { type: 'trim.pitch', angle: trimAngle(3) };
    expect(holds(pitch, withControls({ pitchTrim: trimAngle(0.5) }))).toBe(true);
    expect(holds(pitch, withControls({ pitchTrim: trimAngle(-0.5) }))).toBe(false);
    expect(holds(pitch, base)).toBe(false);
    const rudder: AircraftCommand = { type: 'trim.rudder', angle: trimAngle(-2) };
    expect(holds(rudder, withControls({ rudderTrim: trimAngle(-1.95) }))).toBe(true);
    expect(readbackHint(pitch)).toMatch(/hydraulic/);
    expect(readbackHint(thrust(0))).toMatch(/hardware throttle/);
  });

  it('names the flight control targets and their capability', () => {
    expect(commandTarget(thrust(0))).toBe('thrust.levers');
    expect(commandTarget({ type: 'flaps.set', position: '1' })).toBe('flaps');
    expect(requiredCapability({ type: 'trim.rudder', angle: trimAngle(0) })).toBe('flightControls');
  });
});

describe('loadsheet command', () => {
  type LoadsheetCommand = Extract<AircraftCommand, { type: 'loading.loadsheet' }>;
  const sheet = (patch: Partial<LoadsheetCommand> = {}): LoadsheetCommand => ({
    type: 'loading.loadsheet',
    passengers: [31, 36, 42, 41],
    passengerMass: kilograms(84),
    baggageMass: kilograms(20),
    cargo: [1_660, 1_420, 1_235, 876].map(kilograms),
    fuel: kilograms(9_800),
    ...patch,
  });
  const loaded = (patch: Partial<NonNullable<CockpitState['loading']>> = {}) =>
    cockpit({
      loading: {
        boardingActive: true,
        refuelActive: true,
        passengerMass: kilograms(84),
        baggageMass: kilograms(20),
        targetPassengers: [31, 36, 42, 41],
        targetCargo: [1_660, 1_420, 1_235.4, 876].map(kilograms),
        targetFuel: kilograms(9_791),
        ...patch,
      },
    });

  it('needs the boarding capability and has one target', () => {
    expect(requiredCapability(sheet())).toBe('boarding');
    expect(commandTarget(sheet())).toBe('loading.loadsheet');
  });

  it('validates counts and masses', () => {
    expect(validateCommand(sheet())).toBeNull();
    for (const bad of [
      sheet({ passengers: [] }),
      sheet({ passengers: [1.5, 0, 0, 0] }),
      sheet({ passengers: [-1, 0, 0, 0] }),
      sheet({ cargo: [kilograms(-5)] }),
      sheet({ fuel: kilograms(500_000) }),
      sheet({ passengerMass: kilograms(400) }),
      sheet({ passengers: Array.from({ length: 13 }, () => 0) }),
    ])
      expect(validateCommand(bad)?.code).toBe('LOAD_OUT_OF_RANGE');
  });

  it('is refused unless stopped on the ground, and always guarded', () => {
    expect(operationalRejection(sheet(), onGround())).toBeNull();
    expect(operationalRejection(sheet(), onGround({ groundSpeed: knots(8) }))?.code).toBe(
      'NOT_STOPPED_ON_GROUND',
    );
    expect(operationalRejection(sheet(), onGround({ onGround: false }))?.code).toBe(
      'NOT_STOPPED_ON_GROUND',
    );
    const guard = commandGuard(sheet(), { onGround: true, groundSpeed: knots(0) });
    expect(guard?.title).toBe('SEND LOADSHEET');
    expect(guard?.detail).toContain('150 passengers and 5191 kg');
    expect(readbackHint(sheet())).toContain('flyPad');
  });

  it('confirms when the aircraft shows the targets', () => {
    const readback = expectedReadback(sheet(), cockpit());
    expect(readback(loaded())).toBe(true);
    expect(readback(cockpit())).toBe(false);
    expect(readback(loaded({ targetPassengers: [31, 36, 42, 40] }))).toBe(false);
    expect(readback(loaded({ targetCargo: [0, 0, 0, 0].map(kilograms) }))).toBe(false);
    expect(readback(loaded({ targetFuel: kilograms(9_000) }))).toBe(false);
    expect(readback(loaded({ passengerMass: kilograms(90) }))).toBe(false);
  });
});

describe('ATC, TCAS, CABIN PRESS and panel lighting commands', () => {
  const base = cockpit();
  const holds = (command: AircraftCommand, state: CockpitState) =>
    expectedReadback(command, base)(state);
  const radios = (patch: Partial<CockpitState['radios']>) =>
    cockpit({ radios: { ...base.radios, ...patch } });
  const press = (patch: Partial<CockpitState['overhead']['cabinPressure']>) =>
    cockpit({
      overhead: { ...base.overhead, cabinPressure: { ...base.overhead.cabinPressure, ...patch } },
    });

  it('reads back the transponder and TCAS selectors', () => {
    const atc = base.radios.atc;
    expect(
      holds({ type: 'transponder.mode', mode: 'on' }, radios({ atc: { ...atc, mode: 'on' } })),
    ).toBe(true);
    expect(holds({ type: 'transponder.mode', mode: 'on' }, base)).toBe(atc.mode === 'on');
    expect(
      holds({ type: 'transponder.system', system: 2 }, radios({ atc: { ...atc, system: 2 } })),
    ).toBe(true);
    expect(
      holds(
        { type: 'transponder.altReporting', on: false },
        radios({ atc: { ...atc, altReporting: false } }),
      ),
    ).toBe(true);
    expect(holds({ type: 'transponder.ident' }, radios({ atc: { ...atc, ident: true } }))).toBe(
      true,
    );
    expect(holds({ type: 'transponder.ident' }, radios({ atc: { ...atc, ident: false } }))).toBe(
      false,
    );
    expect(
      holds(
        { type: 'tcas.mode', mode: 'ta' },
        radios({ tcas: { ...base.radios.tcas, mode: 'ta' } }),
      ),
    ).toBe(true);
    expect(
      holds(
        { type: 'tcas.traffic', traffic: 'blw' },
        radios({ tcas: { ...base.radios.tcas, traffic: 'blw' } }),
      ),
    ).toBe(true);
    expect(readbackHint({ type: 'transponder.ident' })).toMatch(/IDENT/);
    expect(readbackHint({ type: 'tcas.mode', mode: 'ta' })).toBeNull();
  });

  it('reads back the CABIN PRESS panel', () => {
    expect(holds({ type: 'press.modeSel', auto: false }, press({ modeSelAuto: false }))).toBe(true);
    expect(holds({ type: 'press.ditching', on: true }, press({ ditching: true }))).toBe(true);
    expect(holds({ type: 'press.manVs', direction: 'up' }, press({ manVs: 'up' }))).toBe(true);
    expect(holds({ type: 'press.manVs', direction: 'up' }, press({ manVs: null }))).toBe(false);
    const elevation = (value: number | null): AircraftCommand => ({
      type: 'press.landingElevation',
      elevation: value === null ? null : feet(value),
    });
    expect(holds(elevation(null), press({ landingElevation: null }))).toBe(true);
    expect(holds(elevation(null), press({ landingElevation: feet(500) }))).toBe(false);
    expect(holds(elevation(500), press({ landingElevation: feet(500) }))).toBe(true);
    expect(holds(elevation(500), press({ landingElevation: null }))).toBe(false);
  });

  it('validates the landing elevation and panel light brightness', () => {
    const elevation = (value: number | null): AircraftCommand => ({
      type: 'press.landingElevation',
      elevation: value === null ? null : feet(value),
    });
    expect(validateCommand(elevation(null))).toBeNull();
    expect(validateCommand(elevation(-2000))).toBeNull();
    expect(validateCommand(elevation(14_000))).toBeNull();
    expect(validateCommand(elevation(14_100))?.code).toBe('LDG_ELEV_OUT_OF_RANGE');
    expect(validateCommand(elevation(150))?.code).toBe('LDG_ELEV_OUT_OF_RANGE');
    const light = (value: number): AircraftCommand => ({
      type: 'panelLight.brightness',
      light: 'floodPedestal',
      brightness: percent(value),
    });
    expect(validateCommand(light(40))).toBeNull();
    expect(validateCommand(light(140))?.code).toBe('BRIGHTNESS_OUT_OF_RANGE');
    const lit = cockpit({ panelLights: { ...base.panelLights, floodPedestal: percent(40) } });
    expect(holds(light(40), lit)).toBe(true);
  });

  it('names targets and capabilities', () => {
    expect(commandTarget({ type: 'tcas.mode', mode: 'ta' })).toBe('tcas.mode');
    expect(commandTarget({ type: 'press.ditching', on: true })).toBe('press.ditching');
    expect(
      commandTarget({ type: 'panelLight.brightness', light: 'ovhdInteg', brightness: percent(1) }),
    ).toBe('panelLight.ovhdInteg');
    expect(requiredCapability({ type: 'transponder.ident' })).toBe('radios');
    expect(requiredCapability({ type: 'press.manVs', direction: 'dn' })).toBe('overhead');
    expect(
      requiredCapability({
        type: 'panelLight.brightness',
        light: 'ovhdInteg',
        brightness: percent(1),
      }),
    ).toBe('lighting');
    expect(LIGHT_POSITIONS.annunciator).toEqual(['dim', 'brt', 'test']);
  });
});

describe('fuel crossfeed', () => {
  it('reads back X FEED and needs the fuel system', () => {
    const base = cockpit();
    const open = cockpit({ overhead: { ...base.overhead, fuelCrossfeed: true } });
    const command: AircraftCommand = { type: 'fuel.crossfeed', on: true };
    expect(expectedReadback(command, base)(open)).toBe(true);
    expect(expectedReadback(command, base)(base)).toBe(false);
    expect(commandTarget(command)).toBe('fuel.crossfeed');
    expect(requiredCapability(command)).toBe('fuelSystem');
    expect(validateCommand(command)).toBeNull();
  });
});

describe('camera commands', () => {
  const external = cockpit({
    camera: {
      mode: 'external',
      view: { type: 'externalQuickview', index: 3 },
      viewCounts: { pilot: 5, instrument: 8, quickview: 8, externalQuickview: 8, fixed: 0 },
    },
  });

  it('reads back the mode and the view, in the mode the view lives in', () => {
    const base = cockpit();
    const toExternal: AircraftCommand = { type: 'camera.setMode', mode: 'external' };
    expect(expectedReadback(toExternal, base)(external)).toBe(true);
    expect(expectedReadback(toExternal, base)(base)).toBe(false);
    const view: AircraftCommand = {
      type: 'camera.selectView',
      view: 'externalQuickview',
      index: 3,
    };
    expect(expectedReadback(view, base)(external)).toBe(true);
    expect(expectedReadback({ ...view, index: 2 }, base)(external)).toBe(false);
    expect(expectedReadback({ type: 'camera.reset' }, base)(base)).toBe(true);
    expect(expectedReadback(toExternal, base)(cockpit({ camera: null }))).toBe(false);
  });

  it('validates the view index and needs the camera capability', () => {
    expect(validateCommand({ type: 'camera.selectView', view: 'pilot', index: 1.5 })?.code).toBe(
      'CAMERA_VIEW_OUT_OF_RANGE',
    );
    expect(validateCommand({ type: 'camera.selectView', view: 'pilot', index: -1 })?.code).toBe(
      'CAMERA_VIEW_OUT_OF_RANGE',
    );
    expect(validateCommand({ type: 'camera.selectView', view: 'instrument', index: 4 })).toBeNull();
    expect(validateCommand({ type: 'camera.setMode', mode: 'drone' })).toBeNull();
    expect(requiredCapability({ type: 'camera.reset' })).toBe('camera');
    expect(commandTarget({ type: 'camera.setMode', mode: 'drone' })).toBe('camera.view');
    expect(commandTarget({ type: 'camera.selectView', view: 'pilot', index: 1 })).toBe(
      'camera.view',
    );
    expect(commandTarget({ type: 'camera.reset' })).toBe('camera.reset');
    expect(readbackHint({ type: 'camera.reset' })).toMatch(/menu/);
    expect(commandGuard({ type: 'camera.reset' }, onGround())).toBeNull();
  });

  it('refuses views the aircraft does not have, and cameras not read yet', () => {
    const view: AircraftCommand = { type: 'camera.selectView', view: 'instrument', index: 9 };
    expect(operationalRejection(view, onGround())?.code).toBe('CAMERA_VIEW_OUT_OF_RANGE');
    expect(operationalRejection({ ...view, index: 8 }, onGround())).toBeNull();
    const unread = onGround({ cockpit: cockpit({ camera: null }) });
    expect(operationalRejection(view, unread)?.code).toBe('CAMERA_NOT_AVAILABLE');
    expect(operationalRejection({ type: 'camera.reset' }, unread)?.code).toBe(
      'CAMERA_NOT_AVAILABLE',
    );
    expect(operationalRejection({ type: 'camera.setMode', mode: 'drone' }, onGround())).toBeNull();
  });
});

describe('camera travelling plans', () => {
  const sixDof = {
    mode: 'other',
    view: null,
    viewCounts: { pilot: 5, instrument: 8, quickview: 8, externalQuickview: 8, fixed: 19 },
  } as const;
  const playing = cockpit({ camera: sixDof });
  const orbit: AircraftCommand = { type: 'camera.travel', plan: 'gateOrbit' };
  const stop: AircraftCommand = { type: 'camera.stopTravel' };

  it('share one target, need the camera capability and are never guarded', () => {
    expect(validateCommand(orbit)).toBeNull();
    expect(validateCommand({ type: 'camera.travel', plan: 'nope' } as never)?.code).toBe(
      'UNKNOWN_TRAVEL_PLAN',
    );
    for (const holdSec of [2, 30])
      expect(validateCommand({ type: 'camera.travel', plan: 'fixedCuts', holdSec })).toBeNull();
    for (const holdSec of [1, 31, Number.NaN])
      expect(validateCommand({ type: 'camera.travel', plan: 'fixedCuts', holdSec })?.code).toBe(
        'TRAVEL_HOLD_OUT_OF_RANGE',
      );
    expect(commandTarget(orbit)).toBe('camera.travel');
    expect(commandTarget(stop)).toBe('camera.travel');
    expect(requiredCapability(orbit)).toBe('camera');
    expect(commandGuard(orbit, onGround())).toBeNull();
    expect(readbackHint(stop)).toMatch(/menu/);
  });

  it('read back as the 6DOF camera while playing, and as any other mode once stopped', () => {
    expect(expectedReadback(orbit, cockpit())(playing)).toBe(true);
    expect(expectedReadback(orbit, cockpit())(cockpit())).toBe(false);
    expect(expectedReadback(stop, playing)(cockpit())).toBe(true);
    expect(expectedReadback(stop, playing)(playing)).toBe(false);
    expect(expectedReadback(stop, playing)(cockpit({ camera: null }))).toBe(false);
  });

  it('refuse a plan that does not fit what the aircraft is doing, and a stop with nothing playing', () => {
    expect(operationalRejection(orbit, onGround())).toBeNull();
    const flying = onGround({ onGround: false, groundSpeed: knots(250) });
    expect(operationalRejection(orbit, flying)).toMatchObject({
      code: 'TRAVEL_PLAN_NOT_NOW',
      detail: 'Only on the ground.',
    });
    expect(operationalRejection({ type: 'camera.travel', plan: 'highOrbit' }, flying)).toBeNull();
    expect(
      operationalRejection(orbit, onGround({ cockpit: cockpit({ camera: null }) }))?.code,
    ).toBe('CAMERA_NOT_AVAILABLE');
    const instrument = cockpit({
      camera: { ...sixDof, mode: 'cockpit', view: { type: 'instrument', index: 3 } },
    });
    expect(operationalRejection(stop, onGround({ cockpit: instrument }))?.code).toBe(
      'NO_TRAVEL_RUNNING',
    );
    expect(operationalRejection(stop, onGround({ cockpit: playing }))).toBeNull();
    const captain = cockpit({
      camera: { ...sixDof, mode: 'cockpit', view: { type: 'pilot', index: 1 } },
    });
    // A view sequence may be playing while one of its views shows (the captain's seat included).
    expect(operationalRejection(stop, onGround({ cockpit: captain }))).toBeNull();
    const window = cockpit({
      camera: { ...sixDof, mode: 'fixed', view: { type: 'fixed', index: 13 } },
    });
    expect(operationalRejection(stop, onGround({ cockpit: window }))).toBeNull();
    // A sequence is read back on its first view.
    const interior: AircraftCommand = { type: 'camera.travel', plan: 'interiorCuts' };
    expect(expectedReadback(interior, onGround().cockpit)(captain)).toBe(true);
    expect(expectedReadback(interior, onGround().cockpit)(window)).toBe(false);
  });
});

describe('ECAM control panel keys', () => {
  const key: AircraftCommand = { type: 'ecam.press', button: 'clr' };

  it('are momentary efis commands, each on its own target', () => {
    expect(validateCommand(key)).toBeNull();
    expect(operationalRejection(key, onGround())).toBeNull();
    expect(commandGuard(key, onGround())).toBeNull();
    expect(requiredCapability(key)).toBe('efis');
    expect(commandTarget({ type: 'ecam.press', button: 'fctl' })).toBe('ecam.fctl');
    expect(readbackHint(key)).toBeNull();
    expect(expectedReadback(key, cockpit())(cockpit())).toBe(true);
  });
});

describe('MASTER WARN and MASTER CAUT pushbuttons', () => {
  const warn: AircraftCommand = { type: 'master.press', light: 'warning' };

  it('are momentary efis commands, each on its own target', () => {
    expect(validateCommand(warn)).toBeNull();
    expect(operationalRejection(warn, onGround())).toBeNull();
    expect(commandGuard(warn, onGround())).toBeNull();
    expect(requiredCapability(warn)).toBe('efis');
    expect(commandTarget(warn)).toBe('master.warning');
    expect(commandTarget({ type: 'master.press', light: 'caution' })).toBe('master.caution');
    expect(readbackHint(warn)).toBeNull();
    // A warning the FWS keeps leaves the light on: the press still counts as done.
    const lit = cockpit({ masterLights: { warning: true, caution: false } });
    expect(expectedReadback(warn, lit)(lit)).toBe(true);
  });
});

describe('pushback tug commands', () => {
  const tugged = (tug: Partial<CockpitState['ground']['tug']>, pushback = true) =>
    cockpit({
      ground: {
        ...cockpit().ground,
        pushback,
        tug: { ...cockpit().ground.tug, status: 'attached', ...tug },
      },
    });

  it('accepts factors from -1 to 1 only', () => {
    for (const factor of [-1, -0.37, 0, 1])
      expect(validateCommand({ type: 'pushback.speed', factor })).toBeNull();
    for (const factor of [1.01, -2, Number.NaN])
      expect(validateCommand({ type: 'pushback.steer', factor })?.code).toBe(
        'TUG_FACTOR_OUT_OF_RANGE',
      );
    expect(validateCommand({ type: 'pushback.tug', attached: true })).toBeNull();
  });

  it('reads back the tug call and the commanded factors', () => {
    const call = expectedReadback({ type: 'pushback.tug', attached: true }, cockpit());
    expect(call(cockpit())).toBe(false);
    expect(call(tugged({ status: 'inTransit' }))).toBe(true);
    const release = expectedReadback({ type: 'pushback.tug', attached: false }, cockpit());
    expect(release(tugged({}, false))).toBe(true);
    const speed = expectedReadback({ type: 'pushback.speed', factor: -0.3 }, cockpit());
    expect(speed(tugged({ speedFactor: -0.3001 }))).toBe(true);
    expect(speed(tugged({ speedFactor: -0.2 }))).toBe(false);
    const steer = expectedReadback({ type: 'pushback.steer', factor: 0.5 }, cockpit());
    expect(steer(tugged({ steerFactor: 0.5 }))).toBe(true);
    expect(steer(tugged({ steerFactor: 0 }))).toBe(false);
  });

  it('names its targets, capability and hints', () => {
    expect(commandTarget({ type: 'pushback.tug', attached: true })).toBe('pushback.tug');
    expect(commandTarget({ type: 'pushback.speed', factor: 0 })).toBe('pushback.speed');
    expect(commandTarget({ type: 'pushback.steer', factor: 0 })).toBe('pushback.steer');
    expect(requiredCapability({ type: 'pushback.steer', factor: 0 })).toBe('pushback');
    expect(readbackHint({ type: 'pushback.tug', attached: true })).toMatch(/stopped/);
    expect(readbackHint({ type: 'pushback.speed', factor: 0 })).toMatch(/attached/);
  });
});
