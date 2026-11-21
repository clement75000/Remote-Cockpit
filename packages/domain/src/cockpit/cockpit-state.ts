import type { Brand } from '@remote-cockpit/shared';
import type { DegreesMagnetic, Feet, FeetPerMinute, Knots, Timestamp } from '../units';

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

export const mach = (value: number): Mach => finite(value, 'Mach') as Mach;
export const kilohertz = (value: number): Kilohertz => finite(value, 'Kilohertz') as Kilohertz;

// ── Autoflight (FCU) ─────────────────────────────────────────────────────────

export type SpeedUnit = 'kt' | 'mach';
export type AutothrustStatus = 'off' | 'armed' | 'active';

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
] as const;
export type LightId = (typeof LIGHT_IDS)[number];
export type LightPosition = 'off' | 'on' | 'auto' | 'retract' | 'taxi' | 'takeoff' | 'arm';

/** The positions each overhead switch has, in panel order (left/top first). */
export const LIGHT_POSITIONS: Readonly<Record<LightId, readonly LightPosition[]>> = {
  beacon: ['off', 'on'],
  wing: ['off', 'on'],
  navLogo: ['off', 'on'],
  runwayTurnoff: ['off', 'on'],
  landing: ['retract', 'off', 'on'],
  nose: ['off', 'taxi', 'takeoff'],
  strobe: ['off', 'auto', 'on'],
  seatBelts: ['off', 'on'],
  noSmoking: ['off', 'auto', 'on'],
  emerExit: ['off', 'arm', 'on'],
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
}

// ── Ground ───────────────────────────────────────────────────────────────────

export type DoorId = 'main' | 'catering' | 'cargo';
export type DoorPosition = 'closed' | 'moving' | 'open';

export interface GroundState {
  readonly parkingBrake: boolean;
  readonly doors: Readonly<Record<DoorId, DoorPosition>>;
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
  readonly radios: RadiosState;
  readonly ground: GroundState;
}
