import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  flightPathAngle,
  flightPathAngleOf,
  knots,
  mach,
  type AircraftCommand,
  type FcuKnob,
} from '@remote-cockpit/domain';
import type {
  AircraftCommandDto,
  AircraftStateDto,
  AutoflightDto,
  CommandLogDto,
} from '@remote-cockpit/shared';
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
  /** A pilot-selected target is shown (cyan digits); `false` for dashes or a managed target. */
  readonly selected: boolean;
  /** The number in the window (`null` when dashed), for assistive technology. */
  readonly value: number | null;
  readonly steps: readonly FcuStep[];
  /** The aircraft's actual value for this window, e.g. "IAS 251". */
  readonly actual: string | null;
  /** Command targets whose lifecycle the window shows. */
  readonly targets: readonly string[];
  /** Mode legends above the value, e.g. SPD | MACH; the active one is lit (docs/architecture/17 §8.2). */
  readonly legends: readonly { readonly label: string; readonly active: boolean }[];
  /** What PUSH and PULL do here, so the pilot does not need the manual. */
  readonly pushHint: string;
  readonly pullHint: string;
}

/** Coarse steps (±10, ±1000, ±500) on the upper row, fine steps below. */
export function splitSteps(steps: readonly FcuStep[]): {
  readonly coarse: readonly FcuStep[];
  readonly fine: readonly FcuStep[];
} {
  const sorted = steps.toSorted((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const big = Math.abs(sorted[0]?.delta ?? 0);
  const order = (list: readonly FcuStep[]) => list.toSorted((a, b) => a.delta - b.delta);
  return {
    coarse: order(steps.filter((s) => Math.abs(s.delta) === big)),
    fine: order(steps.filter((s) => Math.abs(s.delta) !== big)),
  };
}

const step = (delta: number, digits = 0): FcuStep => {
  const text = Math.abs(delta).toFixed(digits);
  return {
    label: `${delta < 0 ? '−' : '+'}${digits > 0 ? text.replace(/^0/, '') : text}`,
    accessibleLabel: `${delta < 0 ? 'decrease' : 'increase'} by ${text}`,
    delta,
  };
};

const STEPS: Readonly<Record<FcuKnob | 'mach' | 'flightPathAngle', readonly FcuStep[]>> = {
  speed: [step(-10), step(-1), step(1), step(10)],
  mach: [step(-0.05, 2), step(-0.01, 2), step(0.01, 2), step(0.05, 2)],
  heading: [step(-10), step(-1), step(1), step(10)],
  altitude: [step(-1000), step(-100), step(100), step(1000)],
  verticalSpeed: [step(-500), step(-100), step(100), step(500)],
  flightPathAngle: [step(-0.5, 1), step(-0.1, 1), step(0.1, 1), step(0.5, 1)],
};

export const formatFcuVerticalSpeed = (fpm: number): string =>
  fpm === 0 ? '00' : `${fpm > 0 ? '+' : '−'}${String(Math.abs(fpm)).padStart(4, '0')}`;

/** "+2.5", "−3.0", "0.0": the V/S-FPA window in TRK-FPA mode. */
export const formatFcuFlightPathAngle = (degrees: number): string =>
  `${degrees > 0 ? '+' : degrees < 0 ? '−' : ''}${Math.abs(degrees).toFixed(1)}`;

/** The flight path angle being flown, `null` without a position or when too slow to tell. */
const actualFlightPathAngle = (position: Position | undefined): number | null =>
  position
    ? flightPathAngleOf(feetPerMinute(position.verticalSpeed), knots(position.groundSpeed))
    : null;

/**
 * What a window's LCD draws for its value: the V/S window writes its hundreds as small "oo"
 * ("+1500" → "+15oo", 0 → "00oo"), as the aircraft's FCU does. Other windows draw their display.
 */
export function fcuSegmentText(view: Pick<FcuWindowView, 'label' | 'display' | 'value'>): string {
  if (view.label !== 'V/S' || view.value === null) return view.display;
  return view.value === 0 ? '00oo' : `${view.display.slice(0, -2)}oo`;
}

const signed = (value: number) =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${String(Math.abs(value))}`;

/** The V/S-FPA window: a vertical speed in HDG-V/S mode, an angle in TRK-FPA mode. */
function verticalWindow(a: Autoflight, position: Position | undefined): FcuWindowView {
  const common = {
    knob: 'verticalSpeed',
    managed: false,
    targets: ['fcu.verticalSpeed', 'fcu.flightPathAngle', 'fcu.verticalSpeed.mode'],
    legends: [
      { label: 'V/S', active: !a.trkFpa },
      { label: 'FPA', active: a.trkFpa },
    ],
    pushHint: 'LVL OFF',
    pullHint: 'SEL',
  } as const;
  if (a.trkFpa) {
    const angle = a.selectedFlightPathAngle;
    const flown = actualFlightPathAngle(position);
    return {
      ...common,
      label: 'FPA',
      accessibleLabel: 'Selected flight path angle',
      display: angle === null ? '-----' : formatFcuFlightPathAngle(angle),
      accessibleValue: angle === null ? 'dashes' : `${formatFcuFlightPathAngle(angle)} degrees`,
      selected: angle !== null,
      value: angle,
      steps: STEPS.flightPathAngle,
      // Too slow for an angle: dashes, so the line keeps its place.
      actual: position ? `FPA ${flown === null ? '---' : formatFcuFlightPathAngle(flown)}` : null,
    };
  }
  const speed = a.selectedVerticalSpeed;
  return {
    ...common,
    label: 'V/S',
    accessibleLabel: 'Selected vertical speed',
    display: speed === null ? '-----' : formatFcuVerticalSpeed(speed),
    accessibleValue: speed === null ? 'dashes' : `${signed(speed)} feet per minute`,
    selected: speed !== null,
    value: speed,
    steps: STEPS.verticalSpeed,
    actual: position ? `V/S ${signed(Math.round(position.verticalSpeed / 100) * 100)}` : null,
  };
}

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
      selected: speed !== null && !a.speedManaged,
      value: speed,
      steps: isMach ? STEPS.mach : STEPS.speed,
      actual: position ? `IAS ${String(Math.round(position.indicatedAirspeed))}` : null,
      targets: ['fcu.speed', 'fcu.speed.mode', 'fcu.speedUnit'],
      legends: [
        { label: 'SPD', active: !isMach },
        { label: 'MACH', active: isMach },
      ],
      pushHint: 'MNGD',
      pullHint: 'SEL',
    },
    {
      knob: 'heading',
      label: 'HDG',
      accessibleLabel: 'Selected heading',
      display: a.selectedHeading === null ? '---' : String(a.selectedHeading).padStart(3, '0'),
      accessibleValue:
        a.selectedHeading === null ? 'managed, dashes' : `${String(a.selectedHeading)} degrees`,
      managed: a.headingManaged,
      selected: a.selectedHeading !== null && !a.headingManaged,
      value: a.selectedHeading,
      steps: STEPS.heading,
      actual: position ? `HDG ${String(Math.round(position.heading)).padStart(3, '0')}` : null,
      targets: ['fcu.heading', 'fcu.heading.mode'],
      legends: [
        { label: 'HDG', active: !a.trkFpa },
        { label: 'TRK', active: a.trkFpa },
      ],
      pushHint: 'MNGD',
      pullHint: 'SEL',
    },
    {
      knob: 'altitude',
      label: 'ALT',
      accessibleLabel: 'Selected altitude',
      display: String(a.selectedAltitude),
      accessibleValue: `${String(a.selectedAltitude)} feet`,
      managed: a.altitudeManaged,
      selected: !a.altitudeManaged,
      value: a.selectedAltitude,
      steps: STEPS.altitude,
      actual: position ? `ALT ${String(Math.round(position.indicatedAltitude))}` : null,
      targets: ['fcu.altitude', 'fcu.altitude.mode'],
      legends: [{ label: 'ALT', active: true }],
      pushHint: 'MNGD',
      pullHint: 'OP',
    },
    verticalWindow(a, position),
  ];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The value a still-pending set command is heading for, so quick taps add up. */
function pendingTarget(log: CommandLogDto | undefined, target: string): number | null {
  const latest = latestExecution(log, [target]);
  if (latest?.status !== 'pending') return null;
  return commandValue(latest.command);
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
  /** The value this page just sent for the knob, before the server logs it (auto-repeat). */
  justSent: number | null = null,
): AircraftCommand {
  const pending = (target: string) => justSent ?? pendingTarget(log, target);
  switch (knob) {
    case 'speed': {
      if (a.speedUnit === 'mach') {
        const base = pending('fcu.speed') ?? a.selectedMach ?? 0.78;
        return {
          type: 'fcu.setMach',
          mach: mach(clamp(Math.round((base + delta) * 100) / 100, 0.1, 0.99)),
        };
      }
      const base =
        pending('fcu.speed') ?? a.selectedSpeed ?? Math.round(position?.indicatedAirspeed ?? 250);
      return { type: 'fcu.setSpeed', speed: knots(clamp(Math.round(base + delta), 100, 399)) };
    }
    case 'heading': {
      const base =
        pending('fcu.heading') ?? a.selectedHeading ?? Math.round(position?.heading ?? 0);
      return { type: 'fcu.setHeading', heading: degreesMagnetic(Math.round(base + delta)) };
    }
    case 'altitude': {
      const base = pending('fcu.altitude') ?? a.selectedAltitude;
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
      if (a.trkFpa) {
        const base =
          pending('fcu.flightPathAngle') ??
          a.selectedFlightPathAngle ??
          actualFlightPathAngle(position) ??
          0;
        // `+ 0` turns -0 into 0.
        const next = Math.round((base + delta) * 10) / 10 + 0;
        return {
          type: 'fcu.setFlightPathAngle',
          flightPathAngle: flightPathAngle(clamp(next, -9.9, 9.9)),
        };
      }
      const base =
        pending('fcu.verticalSpeed') ??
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

/** The pushbuttons that disconnect or capture: 72 px critical targets (docs/architecture/17 §6.4). */
export const CRITICAL_BUTTONS: ReadonlySet<AutoflightButtonId> = new Set([
  'loc',
  'ap1',
  'ap2',
  'athr',
  'appr',
]);

/**
 * Armed, not active. Only A/THR has the distinction in the read-back today: the button is lit in
 * both cases on the aircraft, and only the FMA tells them apart (armed = no speed control).
 */
export const buttonArmed = (a: Autoflight, button: AutoflightButtonId): boolean =>
  button === 'athr' && a.autothrust === 'armed';

/** Second legend line: A/THR says ACTIVE or ARMED, so armed is never read as active. */
export function buttonLegend(a: Autoflight, button: AutoflightButtonId): string | null {
  if (button !== 'athr') return null;
  switch (a.autothrust) {
    case 'active':
      return 'ACTIVE';
    case 'armed':
      return 'ARMED';
    case 'off':
      return null;
  }
}

/** The value a set command carries, to chain auto-repeat steps before the log catches up. */
export function commandValue(command: AircraftCommandDto): number | null {
  if (command.type === 'fcu.setSpeed') return command.speed;
  if (command.type === 'fcu.setMach') return command.mach;
  if (command.type === 'fcu.setHeading') return command.heading;
  if (command.type === 'fcu.setAltitude') return command.altitude;
  if (command.type === 'fcu.setVerticalSpeed') return command.verticalSpeed;
  if (command.type === 'fcu.setFlightPathAngle') return command.flightPathAngle;
  return null;
}

/** Held long enough, a fine step becomes the coarse step of the same sign (±1 → ±10). */
export function acceleratedDelta(view: FcuWindowView, delta: number, accelerated: boolean): number {
  if (!accelerated) return delta;
  const biggest = Math.max(...view.steps.map((s) => Math.abs(s.delta)));
  return Math.sign(delta) * biggest;
}
