import {
  degreesMagnetic,
  feet,
  hectopascals,
  kilograms,
  kilohertz,
  leverAngle,
  percent,
  trimAngle,
  timestamp,
  type AircraftCapabilities,
  type CockpitState,
  type DetectedAircraft,
} from '@remote-cockpit/domain';

type CockpitOverrides = { readonly sampledAt?: number } & Partial<Omit<CockpitState, 'sampledAt'>>;

/** An A32NX at the gate, engines running, ready to taxi. Override any group for a test. */
export function sampleCockpitState(overrides: CockpitOverrides = {}): CockpitState {
  const { sampledAt, ...groups } = overrides;
  return {
    sampledAt: timestamp(sampledAt ?? 0),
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
      trkFpa: false,
      altitudeIncrement: 1000,
    },
    lighting: {
      beacon: 'on',
      wing: 'off',
      navLogo: 'sys1',
      runwayTurnoff: 'off',
      landing: 'retract',
      nose: 'off',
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
      parkingBrake: true,
      doors: { main: 'closed', catering: 'closed', cargo: 'closed' },
      autobrake: 'off',
      antiskid: true,
      pushback: false,
    },
    overhead: {
      fuelPumps: { l1: true, l2: true, c1: true, c2: true, r1: true, r2: true },
      adirs: { ir1: 'nav', ir2: 'nav', ir3: 'nav' },
      batteries: { bat1: true, bat2: true },
      externalPower: { available: false, on: false },
      crewOxygen: true,
      calls: { mech: false, all: false, fwd: false, aft: false },
      wipers: { left: 'off', right: 'off' },
      antiIce: { wing: false, eng1: false, eng2: false },
      probeWindowHeat: false,
      packs: { pack1: true, pack2: true },
    },
    efis: {
      capt: {
        baroMode: 'qnh',
        baroUnit: 'hPa',
        baro: hectopascals(1013),
        ls: false,
        ndMode: 'arc',
      },
      fo: { baroMode: 'qnh', baroUnit: 'hPa', baro: hectopascals(1013), ls: false, ndMode: 'arc' },
    },
    displays: {
      captPfd: percent(100),
      captNd: percent(100),
      foPfd: percent(100),
      foNd: percent(100),
      ecamUpper: percent(100),
      ecamLower: percent(100),
    },
    flightControls: {
      thrustLevers: { lever1: leverAngle(0), lever2: leverAngle(0) },
      speedbrake: { handle: percent(0), groundSpoilersArmed: false },
      flaps: '0',
      pitchTrim: trimAngle(0),
      rudderTrim: trimAngle(0),
    },
    // Boarded and fuelled for the flight; nothing loading.
    loading: {
      boardingActive: false,
      refuelActive: false,
      passengerMass: kilograms(84),
      baggageMass: kilograms(20),
      targetPassengers: [31, 36, 42, 41],
      targetCargo: [1_660, 1_420, 1_235, 876].map(kilograms),
      targetFuel: kilograms(9_800),
    },
    ...groups,
  };
}

/** Every Flight Deck capability, as the A32NX profile declares them. */
export const flightDeckCapabilities = (): AircraftCapabilities => ({
  aircraftType: 'FBW_A32NX',
  capabilities: new Set([
    'fcu',
    'autopilot',
    'lighting',
    'engines',
    'apu',
    'radios',
    'doors',
    'brakes',
    'mcdu',
    'fuelSystem',
    'elecSystem',
    'bleedSystem',
    'overhead',
    'efis',
    'flightControls',
    'boarding',
  ]),
});

export const sampleDetectedA32nxWithControls = (): DetectedAircraft => ({
  identity: { typeId: 'FBW_A32NX', title: 'FlyByWire A320neo (LEAP)' },
  capabilities: flightDeckCapabilities(),
});
