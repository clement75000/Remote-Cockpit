import type {
  AircraftIdentityDto,
  AircraftStateDto,
  AutoflightDto,
  CommandExecutionDto,
  CommandLogDto,
  SystemsDto,
} from '@remote-cockpit/shared';

export const AUTOFLIGHT: NonNullable<AutoflightDto> = {
  sampledAt: 1,
  speedUnit: 'kt',
  selectedSpeed: null,
  selectedMach: null,
  speedManaged: true,
  selectedHeading: 270,
  headingManaged: false,
  selectedAltitude: 5000,
  altitudeManaged: false,
  selectedVerticalSpeed: null,
  ap1: true,
  ap2: false,
  autothrust: 'armed',
  loc: false,
  appr: false,
  exped: false,
  flightDirector: true,
  trkFpa: false,
  altitudeIncrement: 1000,
};

export const SYSTEMS: NonNullable<SystemsDto> = {
  sampledAt: 1,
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
  },
  engines: {
    engine1: { master: true, state: 'running' },
    engine2: { master: true, state: 'starting' },
    mode: 'norm',
  },
  apu: { master: true, startPushed: false, available: true, bleed: false },
  fire: { eng1: false, eng2: false, apu: false },
  radios: {
    com1: { active: 121_805, standby: 119_255 },
    com2: { active: 121_500, standby: 122_800 },
    nav1: { active: 108_700, standby: 110_300 },
    nav2: { active: 115_350, standby: 113_850 },
    transponderCode: '1000',
  },
  ground: {
    parkingBrake: false,
    doors: { main: 'closed', catering: 'moving', cargo: 'open' },
    autobrake: 'off',
    antiskid: true,
    pushback: false,
  },
  overhead: {
    fuelPumps: { l1: true, l2: true, c1: false, c2: false, r1: true, r2: true },
    adirs: { ir1: 'nav', ir2: 'nav', ir3: 'att' },
    batteries: { bat1: true, bat2: true },
    externalPower: { available: false, on: false },
    crewOxygen: true,
    calls: { mech: false, all: false, fwd: false, aft: false },
    wipers: { left: 'off', right: 'slow' },
    antiIce: { wing: false, eng1: true, eng2: false },
    probeWindowHeat: false,
    packs: { pack1: true, pack2: false },
  },
  efis: {
    capt: { baroMode: 'qnh', baroUnit: 'hPa', baro: 1018, ls: true, ndMode: 'arc' },
    fo: { baroMode: 'std', baroUnit: 'inHg', baro: null, ls: false, ndMode: 'roseNav' },
  },
  displays: {
    captPfd: 100,
    captNd: 75,
    foPfd: 100,
    foNd: 100,
    ecamUpper: 100,
    ecamLower: 42,
  },
  flightControls: {
    thrustLevers: { lever1: 25, lever2: 25 },
    speedbrake: { handle: 0, groundSpoilersArmed: true },
    flaps: '1',
    pitchTrim: 1.2,
    rudderTrim: -0.5,
  },
  loading: {
    boardingActive: false,
    refuelActive: false,
    passengerMass: 84,
    baggageMass: 20,
    targetPassengers: [31, 36, 42, 41],
    targetCargo: [1_660, 1_420, 1_235, 876],
    targetFuel: 9_800,
  },
};

export const position = (
  overrides: Partial<NonNullable<AircraftStateDto>['position']> = {},
): NonNullable<AircraftStateDto> => ({
  sampledAt: Date.now(),
  position: {
    lat: 49.0097,
    lon: 2.5479,
    altitudeMsl: 392,
    heading: 268,
    track: 268,
    groundSpeed: 0,
    indicatedAirspeed: 0,
    verticalSpeed: 0,
    onGround: true,
    ...overrides,
  },
});

export const IDENTITY: NonNullable<AircraftIdentityDto> = {
  typeId: 'FBW_A32NX',
  title: 'FlyByWire A320neo (LEAP) [MOCK]',
  capabilities: [
    'apu',
    'autopilot',
    'brakes',
    'doors',
    'engines',
    'fcu',
    'lighting',
    'radios',
    'overhead',
    'efis',
    'elecSystem',
    'fuelSystem',
    'bleedSystem',
    'flightControls',
  ],
};

export const execution = (overrides: Partial<CommandExecutionDto> = {}): CommandExecutionDto => ({
  id: 'c1',
  command: { type: 'fcu.setAltitude', altitude: 6000 },
  target: 'fcu.altitude',
  status: 'pending',
  guardConfirmed: false,
  submittedAt: 1,
  settledAt: null,
  roundTripMs: null,
  outcome: null,
  ...overrides,
});

export const log = (...recent: CommandExecutionDto[]): CommandLogDto => ({
  recent,
  latency: { samples: 0, p50Ms: null, p95Ms: null, maxMs: null },
});
