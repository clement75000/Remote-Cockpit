import type { CameraState } from './camera';
import type { TugState } from './pushback';
import type { Brand } from '@remote-cockpit/shared';
import type {
  DegreesMagnetic,
  Feet,
  FeetPerMinute,
  Hectopascals,
  Kilograms,
  Knots,
  Celsius,
  Timestamp,
  Volts,
} from '../units';

/** Mach number (dimensionless, but never mixed with knots). */
export type Mach = Brand<number, 'Mach'>;
/** Radio frequency in kilohertz, e.g. 121 500 for 121.500 MHz. */
export type Kilohertz = Brand<number, 'Kilohertz'>;

function finite(value: number, unit: string): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${unit} must be a finite number, got ${String(value)}`);
  }
  return value;
}

/** A potentiometer or handle setting, 0-100 % (display brightness, speedbrake). */
export type Percent = Brand<number, 'Percent'>;
/** Thrust lever angle (TLA), degrees: -20 MAX REV … 45 TO/GA. */
export type LeverAngle = Brand<number, 'LeverAngle'>;
/** A trim surface deflection, degrees. */
export type TrimAngle = Brand<number, 'TrimAngle'>;

export const mach = (value: number): Mach => finite(value, 'Mach') as Mach;
export const kilohertz = (value: number): Kilohertz => finite(value, 'Kilohertz') as Kilohertz;
export const percent = (value: number): Percent => finite(value, 'Percent') as Percent;
export const leverAngle = (value: number): LeverAngle => finite(value, 'LeverAngle') as LeverAngle;
export const trimAngle = (value: number): TrimAngle => finite(value, 'TrimAngle') as TrimAngle;

// ── Autoflight (FCU) ─────────────────────────────────────────────────────────

export type SpeedUnit = 'kt' | 'mach';
export type AutothrustStatus = 'off' | 'armed' | 'active';

/** ALT knob increment selector: 100 or 1000 ft per detent. */
export type AltitudeIncrement = 100 | 1000;

/** What the FCU windows and pushbuttons show (FR-FD-01/02). `null` = window dashed. */
export interface AutoflightState {
  readonly speedUnit: SpeedUnit;
  readonly selectedSpeed: Knots | null;
  readonly selectedMach: Mach | null;
  /** Managed dot next to the SPD window. */
  readonly speedManaged: boolean;
  readonly selectedHeading: DegreesMagnetic | null;
  readonly headingManaged: boolean;
  readonly selectedAltitude: Feet;
  readonly altitudeManaged: boolean;
  readonly selectedVerticalSpeed: FeetPerMinute | null;
  readonly ap1: boolean;
  readonly ap2: boolean;
  readonly autothrust: AutothrustStatus;
  readonly loc: boolean;
  readonly appr: boolean;
  readonly exped: boolean;
  readonly flightDirector: boolean;
  /** HDG-V/S (false) or TRK-FPA (true) reference, the HDG-V/S / TRK-FPA pushbutton. */
  readonly trkFpa: boolean;
  /** ALT knob increment selector (100 / 1000 ft). */
  readonly altitudeIncrement: AltitudeIncrement;
}

// ── Lighting ─────────────────────────────────────────────────────────────────

export const LIGHT_IDS = [
  'beacon',
  'wing',
  'navLogo',
  'runwayTurnoff',
  'landing',
  'nose',
  'strobe',
  'seatBelts',
  'noSmoking',
  'emerExit',
  // INT LT panel
  'iceIndStbyCompass',
  'dome',
  'annunciator',
] as const;
export type LightId = (typeof LIGHT_IDS)[number];
export type LightPosition =
  | 'off'
  | 'on'
  | 'auto'
  | 'retract'
  | 'taxi'
  | 'takeoff'
  | 'arm'
  /** NAV & LOGO: lights of system 1 or system 2. */
  | 'sys1'
  | 'sys2'
  /** DOME and ANN LT dimming, ANN LT test. */
  | 'dim'
  | 'brt'
  | 'test';

/** The positions each overhead switch has, in panel order (left/top first). */
export const LIGHT_POSITIONS: Readonly<Record<LightId, readonly LightPosition[]>> = {
  beacon: ['off', 'on'],
  wing: ['off', 'on'],
  navLogo: ['off', 'sys1', 'sys2'],
  runwayTurnoff: ['off', 'on'],
  landing: ['retract', 'off', 'on'],
  nose: ['off', 'taxi', 'takeoff'],
  strobe: ['off', 'auto', 'on'],
  seatBelts: ['off', 'on'],
  noSmoking: ['off', 'auto', 'on'],
  emerExit: ['off', 'arm', 'on'],
  iceIndStbyCompass: ['off', 'on'],
  dome: ['off', 'dim', 'brt'],
  annunciator: ['dim', 'brt', 'test'],
};

export type LightingState = Readonly<Record<LightId, LightPosition>>;

// ── Engines, APU, fire ───────────────────────────────────────────────────────

export type EngineNumber = 1 | 2;
export type EngineRunState = 'off' | 'starting' | 'running' | 'shuttingDown';
export type EngineModeSelector = 'crank' | 'norm' | 'ignStart';

export interface EngineState {
  /** ENG MASTER switch position. */
  readonly master: boolean;
  readonly state: EngineRunState;
  /** Low-pressure spool (fan) speed. */
  readonly n1: Percent;
}

export interface EnginesState {
  readonly engine1: EngineState;
  readonly engine2: EngineState;
  readonly mode: EngineModeSelector;
}

export interface ApuState {
  readonly master: boolean;
  /** START pushbutton pressed (ON light). */
  readonly startPushed: boolean;
  /** AVAIL light: the APU is running and can supply power and bleed. */
  readonly available: boolean;
  readonly bleed: boolean;
}

export type FireZone = 'eng1' | 'eng2' | 'apu';
/** `true` = the fire pushbutton is released (pushed out): the zone is isolated. */
export type FireState = Readonly<Record<FireZone, boolean>>;

/** Fire extinguisher bottles: two per engine, one for the APU. */
export const FIRE_AGENT_IDS = [
  'eng1Agent1',
  'eng1Agent2',
  'apuAgent',
  'eng2Agent1',
  'eng2Agent2',
] as const;
export type FireAgentId = (typeof FIRE_AGENT_IDS)[number];

/** The zone a fire bottle discharges into. */
export const fireAgentZone = (agent: FireAgentId): FireZone =>
  agent === 'apuAgent' ? 'apu' : agent.startsWith('eng1') ? 'eng1' : 'eng2';

/** FIRE panel as read from the aircraft. */
export interface FirePanelState {
  /** Guard over each FIRE pushbutton lifted (the button can only be released then). */
  readonly guards: Readonly<Record<FireZone, boolean>>;
  /** Bottles discharged (DISCH). */
  readonly agentsDischarged: Readonly<Record<FireAgentId, boolean>>;
  /** Lights as lit in the aircraft: the red FIRE pushbutton, and each AGENT's SQUIB/DISCH. */
  readonly lights: {
    readonly handles: Readonly<Record<FireZone, boolean>>;
    readonly agents: Readonly<Record<FireAgentId, LensLights>>;
  };
}

// ── Radios ───────────────────────────────────────────────────────────────────

export type RadioId = 'com1' | 'com2' | 'nav1' | 'nav2';

export interface RadioState {
  readonly active: Kilohertz;
  readonly standby: Kilohertz;
}

export interface RadiosState {
  readonly com1: RadioState;
  readonly com2: RadioState;
  readonly nav1: RadioState;
  readonly nav2: RadioState;
  /** Four octal digits, e.g. "2000". */
  readonly transponderCode: string;
  readonly atc: AtcState;
  readonly tcas: TcasState;
}

export type TransponderSystem = 1 | 2;
export type TransponderMode = 'stby' | 'auto' | 'on';
export const TRANSPONDER_MODES: readonly TransponderMode[] = ['stby', 'auto', 'on'];
export type TcasMode = 'stby' | 'ta' | 'taRa';
export const TCAS_MODES: readonly TcasMode[] = ['stby', 'ta', 'taRa'];
export type TcasTraffic = 'thrt' | 'all' | 'abv' | 'blw';
export const TCAS_TRAFFIC: readonly TcasTraffic[] = ['thrt', 'all', 'abv', 'blw'];

/** ATC (transponder) panel on the pedestal. */
export interface AtcState {
  readonly system: TransponderSystem;
  readonly mode: TransponderMode;
  /** ALT RPTG switch. */
  readonly altReporting: boolean;
  /** IDENT is being squawked (it resets by itself after about 18 s). */
  readonly ident: boolean;
}

export interface TcasState {
  readonly mode: TcasMode;
  /** Traffic shown on the ND: THRT / ALL / ABV / BLW. */
  readonly traffic: TcasTraffic;
}

// ── Ground ───────────────────────────────────────────────────────────────────

export type DoorId = 'main' | 'catering' | 'cargo';
export type DoorPosition = 'closed' | 'moving' | 'open';

/**
 * Simulator ground services the pilot can call or send away: jet bridge, ground power unit and
 * the baggage and catering trucks. The simulator does not report the jet bridge or the trucks, so
 * they are momentary requests; the GPU shows through EXT PWR AVAIL.
 */
export const GROUND_SERVICE_IDS = ['jetway', 'gpu', 'baggage', 'catering'] as const;
export type GroundServiceId = (typeof GROUND_SERVICE_IDS)[number];

/** AUTO BRK selection; `off` = disarmed. */
export type AutobrakeMode = 'off' | 'lo' | 'med' | 'max';

export interface GroundState {
  readonly parkingBrake: boolean;
  readonly doors: Readonly<Record<DoorId, DoorPosition>>;
  /** Armed autobrake mode. */
  readonly autobrake: AutobrakeMode;
  /** A/SKID & N/W STRG switch. */
  readonly antiskid: boolean;
  /** A pushback tug is attached and pushing (drives the PUSHBACK phase, docs/architecture/17 §5.1). */
  readonly pushback: boolean;
  /** The pushback tug: whether it is there and what it was told to do. */
  readonly tug: TugState;
}

// ── Overhead panel ───────────────────────────────────────────────────────────

/** FUEL panel pumps, left to right: L TK 1/2, CTR TK L/R (transfer), R TK 1/2. */
export const FUEL_PUMP_IDS = ['l1', 'l2', 'c1', 'c2', 'r1', 'r2'] as const;
export type FuelPumpId = (typeof FUEL_PUMP_IDS)[number];

export const ADIRS_IDS = ['ir1', 'ir2', 'ir3'] as const;
export type AdirsId = (typeof ADIRS_IDS)[number];
export type AdirsMode = 'off' | 'nav' | 'att';

export type BatteryId = 'bat1' | 'bat2';

/**
 * Two-position overhead pushbuttons worked through `overhead.pushbutton`. `true` is the normal
 * position (GEN on, BUS TIE AUTO, RAM AIR off, AC ESS FEED NORM, HYD pumps AUTO, fuel MODE SEL AUTO…); the
 * lower legend (OFF, ALTN, MAN) lights when it is out of it.
 */
export const OVERHEAD_PUSHBUTTON_IDS = [
  'gen1',
  'gen2',
  'apuGen',
  'busTie',
  'acEssFeed',
  'commercial',
  'galyCab',
  'hydEng1Pump',
  'hydEng2Pump',
  'hydBlueElecPump',
  'hydYellowElecPump',
  'hydPtu',
  'fuelModeSel',
  'adirsIr1',
  'adirsIr2',
  'adirsIr3',
  'adirsAdr1',
  'adirsAdr2',
  'adirsAdr3',
  'engBleed1',
  'engBleed2',
  'hotAir',
  'ramAir',
] as const;
export type OverheadPushbuttonId = (typeof OVERHEAD_PUSHBUTTON_IDS)[number];
/** Read-only lenses: guarded IDG disconnects (irreversible in flight, never commanded here). */
/** `apuBleed` is worked through `apu.bleed`; only its lens lives here. */
export type OverheadIndicatorId = 'idg1' | 'idg2' | 'adirsOnBat' | 'apuBleed';
export type PackId = 'pack1' | 'pack2';

/** PACK FLOW selector (pack flow valves). */
export const PACK_FLOW_POSITIONS = ['lo', 'norm', 'hi'] as const;
export type PackFlow = (typeof PACK_FLOW_POSITIONS)[number];
/** X BLEED selector (crossbleed valve). */
export const X_BLEED_POSITIONS = ['shut', 'auto', 'open'] as const;
export type XBleed = (typeof X_BLEED_POSITIONS)[number];
export type AirCondZone = 'cockpit' | 'fwdCabin' | 'aftCabin';
/** Zone temperature selectors: COLD 18 °C to HOT 30 °C, 24 °C at the 12 o'clock mark. */
export const ZONE_TEMP_RANGE = { min: 18, max: 30, step: 0.2 } as const;

/** AIR COND knobs, as read from the aircraft. */
export interface AirCondKnobs {
  readonly packFlow: PackFlow;
  readonly xBleed: XBleed;
  readonly zoneTemps: Readonly<Record<AirCondZone, Celsius>>;
}
export type AntiIceId = 'wing' | 'eng1' | 'eng2';
/** CALLS panel momentary pushbuttons. */
export const CALL_IDS = ['mech', 'all', 'fwd', 'aft'] as const;
export type CallId = (typeof CALL_IDS)[number];
/** Glareshield attention getters: MASTER WARN (red) and MASTER CAUT (amber). */
export const MASTER_LIGHTS = ['warning', 'caution'] as const;
export type MasterLight = (typeof MASTER_LIGHTS)[number];
/** Both attention getters dark. */
export const MASTER_LIGHTS_OFF: Readonly<Record<MasterLight, boolean>> = {
  warning: false,
  caution: false,
};
/** ECAM control panel (pedestal) pushbuttons: SD page keys and the ECAM function keys. */
export const ECAM_BUTTONS = [
  'toConfig',
  'emerCanc',
  'eng',
  'bleed',
  'press',
  'elec',
  'hyd',
  'fuel',
  'apu',
  'cond',
  'door',
  'wheel',
  'fctl',
  'all',
  'clr',
  'sts',
  'rcl',
] as const;
export type EcamButton = (typeof ECAM_BUTTONS)[number];
/** Every ECAM control panel key dark. */
export const ECAM_LIGHTS_OFF: Readonly<Record<EcamButton, boolean>> = {
  toConfig: false,
  emerCanc: false,
  eng: false,
  bleed: false,
  press: false,
  elec: false,
  hyd: false,
  fuel: false,
  apu: false,
  cond: false,
  door: false,
  wheel: false,
  fctl: false,
  all: false,
  clr: false,
  sts: false,
  rcl: false,
};
/** The keys that call an SD page (STS included): one at a time is lit, the page shown. */
export const ECAM_PAGE_KEYS: ReadonlySet<EcamButton> = new Set([
  'eng',
  'bleed',
  'press',
  'elec',
  'hyd',
  'fuel',
  'apu',
  'cond',
  'door',
  'wheel',
  'fctl',
  'sts',
]);
export type WiperId = 'left' | 'right';
export type WiperSpeed = 'off' | 'slow' | 'fast';
/** CABIN PRESS MAN V/S CTL: a spring-loaded toggle, back to neutral when released. */
export type ManVsDirection = 'up' | 'dn';

/** LDG ELEV knob range when not on AUTO, ft. */
export const LANDING_ELEVATION_RANGE = { min: -2000, max: 14000, step: 100 } as const;

export interface CabinPressureState {
  /** MODE SEL pushbutton AUTO (in); out = MAN. */
  readonly modeSelAuto: boolean;
  /** LDG ELEV knob; `null` = AUTO (the FMS landing elevation). */
  readonly landingElevation: Feet | null;
  /** MAN V/S CTL held UP or DN; `null` = neutral. */
  readonly manVs: ManVsDirection | null;
  readonly ditching: boolean;
}

/** The two halves of a pushbutton lens, as lit in the aircraft (power and ANN LT TEST included). */
export interface LensLights {
  /** Upper legend: FAULT, OPEN, AVAIL… */
  readonly upper: boolean;
  /** Lower legend: OFF, ON, MAN… */
  readonly lower: boolean;
}

/** Lens lights read from the aircraft, never derived from the switch positions by the app. */
export interface OverheadLights {
  readonly batteries: Readonly<Record<BatteryId, LensLights>>;
  readonly fuelPumps: Readonly<Record<FuelPumpId, LensLights>>;
  readonly crossfeed: LensLights;
  readonly externalPower: LensLights;
  readonly packs: Readonly<Record<PackId, LensLights>>;
  readonly antiIce: Readonly<Record<AntiIceId, LensLights>>;
  readonly probeWindowHeat: LensLights;
  readonly crewOxygen: LensLights;
  readonly pressModeSel: LensLights;
  readonly ditching: LensLights;
  readonly pushbuttons: Readonly<Record<OverheadPushbuttonId | OverheadIndicatorId, LensLights>>;
}

export interface OverheadState {
  /** Pushbutton in (pump or transfer valve selected on). */
  readonly fuelPumps: Readonly<Record<FuelPumpId, boolean>>;
  /** FUEL X FEED pushbutton ON (crossfeed valve selected open). */
  readonly fuelCrossfeed: boolean;
  readonly adirs: Readonly<Record<AdirsId, AdirsMode>>;
  /** BAT pushbutton AUTO (in). */
  readonly batteries: Readonly<Record<BatteryId, boolean>>;
  /** BAT voltmeters on the ELEC panel (shown whatever the pushbutton position). */
  readonly batteryVoltage: Readonly<Record<BatteryId, Volts>>;
  /** EXT PWR: a ground power unit is connected (AVAIL), and the pushbutton is ON. */
  readonly externalPower: { readonly available: boolean; readonly on: boolean };
  /** CREW SUPPLY pushbutton in (oxygen supplied to the crew masks). */
  readonly crewOxygen: boolean;
  /** A CALLS pushbutton is held. */
  readonly calls: Readonly<Record<CallId, boolean>>;
  readonly wipers: Readonly<Record<WiperId, WiperSpeed>>;
  readonly antiIce: Readonly<Record<AntiIceId, boolean>>;
  /** PROBE/WINDOW HEAT ON (manual); off = automatic, heated with an engine running. */
  readonly probeWindowHeat: boolean;
  readonly packs: Readonly<Record<PackId, boolean>>;
  readonly airCond: AirCondKnobs;
  readonly cabinPressure: CabinPressureState;
  /** Normal position of each `OverheadPushbuttonId` (see there). */
  readonly pushbuttons: Readonly<Record<OverheadPushbuttonId, boolean>>;
  readonly lights: OverheadLights;
}

// ── Flight controls (pedestal) ───────────────────────────────────────────────

/** Thrust lever detents of the A320, as lever angles (TLA, degrees). */
export const THRUST_DETENTS = {
  maxRev: -20,
  revIdle: -6,
  idle: 0,
  climb: 25,
  flexMct: 35,
  toga: 45,
} as const;
export type ThrustDetent = keyof typeof THRUST_DETENTS;

/** FLAPS lever positions; 1 is CONF 1 or 1+F, chosen by the aircraft. */
export const FLAPS_POSITIONS = ['0', '1', '2', '3', 'full'] as const;
export type FlapsPosition = (typeof FLAPS_POSITIONS)[number];

/**
 * Flap surface of each lever position, % of full travel (A320: 0°, 1+F 10°, 15°, 20°, 40°).
 * CONF 1 is clean flaps (1) or 10° (1+F, the aircraft's choice): both are in position.
 */
export const FLAPS_SURFACE: Readonly<Record<FlapsPosition, readonly number[]>> = {
  '0': [0],
  '1': [0, 25],
  '2': [37.5],
  '3': [50],
  full: [100],
};
const FLAPS_SURFACE_TOLERANCE = 2;

/** The flaps are travelling: the surface has not reached what the lever selects. */
export function flapsInTransit(controls: {
  readonly flaps: FlapsPosition;
  readonly flapsSurface: number;
}): boolean {
  return !FLAPS_SURFACE[controls.flaps].some(
    (target) => Math.abs(controls.flapsSurface - target) <= FLAPS_SURFACE_TOLERANCE,
  );
}

/** THS travel: 4° nose down to 13.5° nose up (positive = nose up). */
export const PITCH_TRIM_RANGE = { min: -4, max: 13.5 } as const;
/** Rudder trim travel: 20° each side (negative = nose left). */
export const RUDDER_TRIM_LIMIT = 20;

/** Landing gear legs, and where each one is. `transit` = neither up and locked nor down and locked. */
export const GEAR_LEG_IDS = ['nose', 'left', 'right'] as const;
export type GearLegId = (typeof GEAR_LEG_IDS)[number];
export type GearLegPosition = 'up' | 'transit' | 'down';

export interface LandingGearState {
  /** Gear lever in the DOWN position. */
  readonly leverDown: boolean;
  readonly legs: Readonly<Record<GearLegId, GearLegPosition>>;
  /** How far each leg is extended, live: 0 = up and locked … 100 = down and locked. */
  readonly extension: Readonly<Record<GearLegId, Percent>>;
}

/** Gear from each leg's extension (%): positions and extension agree by construction. */
export function landingGear(
  leverDown: boolean,
  extension: Readonly<Record<GearLegId, number>>,
): LandingGearState {
  const ext = (leg: GearLegId) => percent(Math.min(100, Math.max(0, extension[leg])));
  return {
    leverDown,
    legs: {
      nose: gearLegPosition(ext('nose') / 100),
      left: gearLegPosition(ext('left') / 100),
      right: gearLegPosition(ext('right') / 100),
    },
    extension: { nose: ext('nose'), left: ext('left'), right: ext('right') },
  };
}

/** Lever down, three greens: the gear of an aircraft on the ground. */
export const GEAR_DOWN_LOCKED: LandingGearState = landingGear(true, {
  nose: 100,
  left: 100,
  right: 100,
});

/** The whole gear at a glance: all legs down and locked, all up and locked, or anything else. */
export type GearStatus = 'down' | 'up' | 'transit';

export function gearStatus(gear: Pick<LandingGearState, 'legs'>): GearStatus {
  const legs = GEAR_LEG_IDS.map((leg) => gear.legs[leg]);
  if (legs.every((leg) => leg === 'down')) return 'down';
  if (legs.every((leg) => leg === 'up')) return 'up';
  return 'transit';
}

/** Leg extension (0 = up, 1 = down) to a position; between the locks is in transit. */
export function gearLegPosition(extension: number): GearLegPosition {
  if (extension >= 0.99) return 'down';
  if (extension <= 0.01) return 'up';
  return 'transit';
}

export interface FlightControlsState {
  readonly thrustLevers: { readonly lever1: LeverAngle; readonly lever2: LeverAngle };
  /** Speed brake handle, 0 = RET … 100 = FULL; ground spoilers armed (handle pulled up). */
  readonly speedbrake: { readonly handle: Percent; readonly groundSpoilersArmed: boolean };
  /** FLAPS lever. */
  readonly flaps: FlapsPosition;
  /** Where the flaps actually are: 0 = retracted … 100 = FULL (40°). */
  readonly flapsSurface: Percent;
  /** THS position, degrees, positive = nose up. */
  readonly pitchTrim: TrimAngle;
  /** Rudder trim, degrees, negative = nose left. */
  readonly rudderTrim: TrimAngle;
  readonly landingGear: LandingGearState;
}

// ── EFIS control panels and display brightness ──────────────────────────────

export type EfisSide = 'capt' | 'fo';
export type BaroMode = 'std' | 'qnh' | 'qfe';
export type BaroUnit = 'hPa' | 'inHg';
export type NdMode = 'roseLs' | 'roseVor' | 'roseNav' | 'arc' | 'plan';
/** Selector positions, left to right as on the EFIS control panel. */
export const ND_MODES: readonly NdMode[] = ['roseLs', 'roseVor', 'roseNav', 'arc', 'plan'];
/** ND range knob, NM, from the first detent to the last. */
export type NdRange = 10 | 20 | 40 | 80 | 160 | 320;
export const ND_RANGES: readonly NdRange[] = [10, 20, 40, 80, 160, 320];
/** ADF / OFF / VOR switches under the ND knobs; 1 is on the left, 2 on the right. */
export type NavaidMode = 'adf' | 'off' | 'vor';
export type NavaidIndex = 1 | 2;
/** CSTR / WPT / VOR.D / NDB on the EFIS panel: one lit at a time, `none` = all off. */
export type NdFilter = 'none' | 'cstr' | 'wpt' | 'vord' | 'ndb';

export interface EfisState {
  readonly baroMode: BaroMode;
  readonly baroUnit: BaroUnit;
  /** The reference set in the baro window; `null` on STD. */
  readonly baro: Hectopascals | null;
  /** LS pushbutton: ILS scales on the PFD. */
  readonly ls: boolean;
  readonly ndMode: NdMode;
  readonly ndRange: NdRange;
  /** Switches 1 and 2, in that order. */
  readonly navaids: readonly [NavaidMode, NavaidMode];
  /** CSTR / WPT / VOR.D / NDB pushbutton lit on the panel. */
  readonly ndFilter: NdFilter;
  /** ARPT pushbutton, independent of the other overlays. */
  readonly arpt: boolean;
  /** TERR ON ND pushbutton: terrain shown on that side's ND. */
  readonly terrOnNd: boolean;
}

// ── Weather radar panel ──────────────────────────────────────────────────────

export type RadarSys = 'sys1' | 'off' | 'sys2';
export type RadarMode = 'wx' | 'wxT' | 'turb' | 'map';

export interface RadarState {
  readonly sys: RadarSys;
  readonly mode: RadarMode;
  /** GCS switch: ground clutter suppression on AUTO. */
  readonly gcs: boolean;
  /** MULTISCAN switch: AUTO, else MAN. */
  readonly multiscan: boolean;
  /** PWS switch: predictive windshear on AUTO. */
  readonly pws: boolean;
}

export const DISPLAY_IDS = [
  'captPfd',
  'captNd',
  'foPfd',
  'foNd',
  'ecamUpper',
  'ecamLower',
] as const;
export type DisplayId = (typeof DISPLAY_IDS)[number];

/** Panel lighting knobs: FLOOD LT MAIN PNL, INTEG LT MAIN PNL & PED, FLOOD LT PED, OVHD INTEG LT. */
export const PANEL_LIGHT_IDS = [
  'floodMainPanel',
  'integMainPanel',
  'floodPedestal',
  'ovhdInteg',
] as const;
export type PanelLightId = (typeof PANEL_LIGHT_IDS)[number];

// ── Loading: boarding and refuelling (Phase 10) ─────────────────────────────

/**
 * The loadsheet the aircraft was asked to load, and whether it is loading it (ADR-0017). Targets
 * change only when written, so they are read with the flight deck for read-back; what is actually
 * on board is the separate `AircraftLoad` sample. Stations in the W&B definition's order.
 */
export interface LoadingState {
  readonly boardingActive: boolean;
  readonly refuelActive: boolean;
  readonly passengerMass: Kilograms;
  readonly baggageMass: Kilograms;
  /** Passengers to board per cabin zone. */
  readonly targetPassengers: readonly number[];
  /** Load per cargo hold, baggage included. */
  readonly targetCargo: readonly Kilograms[];
  readonly targetFuel: Kilograms;
}

/**
 * Read model of the flight deck controls, as read back from the aircraft. This is what command
 * read-back predicates are evaluated against (ADR-0007, ADR-0014). Sampled on change.
 */
export interface CockpitState {
  readonly sampledAt: Timestamp;
  readonly autoflight: AutoflightState;
  readonly lighting: LightingState;
  readonly engines: EnginesState;
  readonly apu: ApuState;
  readonly fire: FireState;
  readonly firePanel: FirePanelState;
  readonly radios: RadiosState;
  readonly ground: GroundState;
  readonly overhead: OverheadState;
  readonly efis: Readonly<Record<EfisSide, EfisState>>;
  /**
   * Sea-level pressure of the simulator's weather: the QNH the simulator's "set altimeter" key (B)
   * puts in the baro window. `null` when it is not read.
   */
  readonly simQnh: Hectopascals | null;
  readonly radar: RadarState;
  /** Display brightness knobs. */
  readonly displays: Readonly<Record<DisplayId, Percent>>;
  /** Panel lighting knobs. */
  readonly panelLights: Readonly<Record<PanelLightId, Percent>>;
  /**
   * ECAM control panel key lights: the SD page shown, STS, CLR. Keys without a light (ALL, RCL,
   * EMER CANC, T.O CONFIG) are always false.
   */
  readonly ecamLights: Readonly<Record<EcamButton, boolean>>;
  /**
   * T.O CONFIG NORMAL memo: a T.O CONFIG test passed and the configuration is still good. Cleared
   * when the configuration stops being normal, or once airborne.
   */
  readonly toConfigNormal: boolean;
  /**
   * Glareshield MASTER WARN and MASTER CAUT lights. The FWS lights the captain's and the first
   * officer's pair together; pressing either pair puts them out.
   */
  readonly masterLights: Readonly<Record<MasterLight, boolean>>;
  readonly flightControls: FlightControlsState;
  /** `null` when the aircraft has no boarding it can be asked for. */
  readonly loading: LoadingState | null;
  /** Simulator cameras; `null` when they are not read. */
  readonly camera: CameraState | null;
}
