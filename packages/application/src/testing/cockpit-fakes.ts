import {
  degreesMagnetic,
  feet,
  kilohertz,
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
    },
    lighting: {
      beacon: 'on',
      wing: 'off',
      navLogo: 'on',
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
    ground: { parkingBrake: true, doors: { main: 'closed', catering: 'closed', cargo: 'closed' } },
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
  ]),
});

export const sampleDetectedA32nxWithControls = (): DetectedAircraft => ({
  identity: { typeId: 'FBW_A32NX', title: 'FlyByWire A320neo (LEAP)' },
  capabilities: flightDeckCapabilities(),
});
