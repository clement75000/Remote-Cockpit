import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  knots,
  mach,
  type AircraftCommand,
  type FcuKnob,
} from '@remote-cockpit/domain';
import type { AircraftStateDto, AutoflightDto, CommandLogDto } from '@remote-cockpit/shared';
import { latestExecution } from './command-lifecycle';

type Autoflight = NonNullable<AutoflightDto>;
type Position = NonNullable<AircraftStateDto>['position'];

export interface FcuStep {
  readonly label: string;
  /** Spoken, e.g. "increase by 1000". */
  readonly accessibleLabel: string;
  readonly delta: number;
}

/** One FCU window, as on the glareshield (docs/architecture/08-wireframes.md W-2). */
export interface FcuWindowView {
  readonly knob: FcuKnob;
  readonly label: string;
  readonly accessibleLabel: string;
  /** What the window shows: digits, or dashes when managed. */
  readonly display: string;
  readonly accessibleValue: string;
  /** Managed dot. */
  readonly managed: boolean;
  readonly steps: readonly FcuStep[];
  /** The aircraft's actual value for this window, e.g. "IAS 251". */
  readonly actual: string | null;
  /** Command targets whose lifecycle the window shows. */
  readonly targets: readonly string[];
}

const step = (delta: number, digits = 0): FcuStep => {
  const text = Math.abs(delta).toFixed(digits);
  return {
    label: `${delta < 0 ? '−' : '+'}${digits > 0 ? text.replace(/^0/, '') : text}`,
    accessibleLabel: `${delta < 0 ? 'decrease' : 'increase'} by ${text}`,
    delta,
  };
};

const STEPS: Readonly<Record<FcuKnob | 'mach', readonly FcuStep[]>> = {
  speed: [step(-10), step(-1), step(1), step(10)],
  mach: [step(-0.05, 2), step(-0.01, 2), step(0.01, 2), step(0.05, 2)],
  heading: [step(-10), step(-1), step(1), step(10)],
  altitude: [step(-1000), step(-100), step(100), step(1000)],
  verticalSpeed: [step(-500), step(-100), step(100), step(500)],
};

export const formatFcuVerticalSpeed = (fpm: number): string =>
  fpm === 0 ? '00' : `${fpm > 0 ? '+' : '−'}${String(Math.abs(fpm)).padStart(4, '0')}`;

const signed = (value: number) =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${String(Math.abs(value))}`;

/** The four FCU windows, left to right, from the aircraft's read-back. */
export function fcuWindows(a: Autoflight, position: Position | undefined): FcuWindowView[] {
  const isMach = a.speedUnit === 'mach';
  const speed = isMach ? a.selectedMach : a.selectedSpeed;
  return [
    {
      knob: 'speed',
      label: isMach ? 'MACH' : 'SPD',
      accessibleLabel: isMach ? 'Selected Mach' : 'Selected speed',
      display: speed === null ? '---' : isMach ? speed.toFixed(2).replace(/^0/, '') : String(speed),
      accessibleValue:
        speed === null
          ? 'managed, dashes'
          : isMach
            ? `Mach ${speed.toFixed(2)}`
            : `${String(speed)} knots`,
      managed: a.speedManaged,
      steps: isMach ? STEPS.mach : STEPS.speed,
      actual: position ? `IAS ${String(Math.round(position.indicatedAirspeed))}` : null,
      targets: ['fcu.speed', 'fcu.speed.mode', 'fcu.speedUnit'],
    },
    {
      knob: 'heading',
      label: 'HDG',
      accessibleLabel: 'Selected heading',
      display: a.selectedHeading === null ? '---' : String(a.selectedHeading).padStart(3, '0'),
      accessibleValue:
        a.selectedHeading === null ? 'managed, dashes' : `${String(a.selectedHeading)} degrees`,
      managed: a.headingManaged,
      steps: STEPS.heading,
      actual: null,
      targets: ['fcu.heading', 'fcu.heading.mode'],
    },
    {
      knob: 'altitude',
      label: 'ALT',
      accessibleLabel: 'Selected altitude',
      display: String(a.selectedAltitude),
      accessibleValue: `${String(a.selectedAltitude)} feet`,
      managed: a.altitudeManaged,
      steps: STEPS.altitude,
      actual: position ? `ALT ${String(Math.round(position.altitudeMsl))}` : null,
      targets: ['fcu.altitude', 'fcu.altitude.mode'],
    },
    {
      knob: 'verticalSpeed',
      label: 'V/S',
      accessibleLabel: 'Selected vertical speed',
      display:
        a.selectedVerticalSpeed === null
          ? '-----'
          : formatFcuVerticalSpeed(a.selectedVerticalSpeed),
      accessibleValue:
        a.selectedVerticalSpeed === null
          ? 'dashes'
          : `${signed(a.selectedVerticalSpeed)} feet per minute`,
      managed: false,
      steps: STEPS.verticalSpeed,
      actual: position ? `V/S ${signed(Math.round(position.verticalSpeed / 100) * 100)}` : null,
      targets: ['fcu.verticalSpeed', 'fcu.verticalSpeed.mode'],
    },
  ];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const wrapHeading = (value: number) => ((Math.round(value) % 360) + 360) % 360;

/** The value a still-pending set command is heading for, so quick taps add up. */
function pendingTarget(log: CommandLogDto | undefined, target: string): number | null {
  const latest = latestExecution(log, [target]);
  if (latest?.status !== 'pending') return null;
  const c = latest.command;
  if (c.type === 'fcu.setSpeed') return c.speed;
  if (c.type === 'fcu.setMach') return c.mach;
  if (c.type === 'fcu.setHeading') return c.heading;
  if (c.type === 'fcu.setAltitude') return c.altitude;
  if (c.type === 'fcu.setVerticalSpeed') return c.verticalSpeed;
  return null;
}

/**
 * The command for one turn of a knob. It starts from the pending value if one is in flight,
 * else the window's read-back, else (dashed window) the aircraft's current value.
 */
export function stepCommand(
  knob: FcuKnob,
  delta: number,
  a: Autoflight,
  position: Position | undefined,
  log: CommandLogDto | undefined,
): AircraftCommand {
  switch (knob) {
    case 'speed': {
      if (a.speedUnit === 'mach') {
        const base = pendingTarget(log, 'fcu.speed') ?? a.selectedMach ?? 0.78;
        return {
          type: 'fcu.setMach',
          mach: mach(clamp(Math.round((base + delta) * 100) / 100, 0.1, 0.99)),
        };
      }
      const base =
        pendingTarget(log, 'fcu.speed') ??
        a.selectedSpeed ??
        Math.round(position?.indicatedAirspeed ?? 250);
      return { type: 'fcu.setSpeed', speed: knots(clamp(Math.round(base + delta), 100, 399)) };
    }
    case 'heading': {
      const base =
        pendingTarget(log, 'fcu.heading') ??
        a.selectedHeading ??
        Math.round(position?.heading ?? 0);
      return { type: 'fcu.setHeading', heading: degreesMagnetic(wrapHeading(base + delta)) };
    }
    case 'altitude': {
      const base = pendingTarget(log, 'fcu.altitude') ?? a.selectedAltitude;
      // Like the knob in 1000 ft mode, ±1000 lands on the 1000 grid (100 → 1000, not 1100): the
      // A32NX rounds to its ALT increment, so 1100 would settle on 1000 and never read back.
      const grid = Math.abs(delta) >= 1000 ? 1000 : 100;
      const next =
        delta > 0
          ? Math.floor(base / grid) * grid + Math.abs(delta)
          : Math.ceil(base / grid) * grid - Math.abs(delta);
      return { type: 'fcu.setAltitude', altitude: feet(clamp(next, 100, 49_000)) };
    }
    case 'verticalSpeed': {
      const base =
        pendingTarget(log, 'fcu.verticalSpeed') ??
        a.selectedVerticalSpeed ??
        Math.round((position?.verticalSpeed ?? 0) / 100) * 100;
      const next = Math.round((base + delta) / 100) * 100;
      return {
        type: 'fcu.setVerticalSpeed',
        verticalSpeed: feetPerMinute(clamp(next, -6000, 6000)),
      };
    }
  }
}

/** FCU pushbuttons, glareshield order (FR-FD-02). */
export const AUTOFLIGHT_BUTTONS = [
  { button: 'fd', label: 'FD', accessibleName: 'Flight directors' },
  { button: 'loc', label: 'LOC', accessibleName: 'Localizer' },
  { button: 'ap1', label: 'AP1', accessibleName: 'Autopilot 1' },
  { button: 'ap2', label: 'AP2', accessibleName: 'Autopilot 2' },
  { button: 'athr', label: 'A/THR', accessibleName: 'Autothrust' },
  { button: 'exped', label: 'EXPED', accessibleName: 'Expedite' },
  { button: 'appr', label: 'APPR', accessibleName: 'Approach' },
] as const;

export type AutoflightButtonId = (typeof AUTOFLIGHT_BUTTONS)[number]['button'];

export function buttonLit(a: Autoflight, button: AutoflightButtonId): boolean {
  switch (button) {
    case 'fd':
      return a.flightDirector;
    case 'loc':
      return a.loc;
    case 'ap1':
      return a.ap1;
    case 'ap2':
      return a.ap2;
    case 'athr':
      return a.autothrust !== 'off';
    case 'exped':
      return a.exped;
    case 'appr':
      return a.appr;
  }
}
