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
};

export const SYSTEMS: NonNullable<SystemsDto> = {
  sampledAt: 1,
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
  ground: { parkingBrake: false, doors: { main: 'closed', catering: 'moving', cargo: 'open' } },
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
  capabilities: ['apu', 'autopilot', 'brakes', 'doors', 'engines', 'fcu', 'lighting', 'radios'],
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
