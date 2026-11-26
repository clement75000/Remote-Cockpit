import type {
  AircraftStateDto,
  AutoflightDto,
  FlightPlanProgressDto,
} from '@remote-cockpit/shared';
import {
  formatAltitude,
  formatHeading,
  formatSpeed,
  formatVerticalSpeed,
} from '../../../shared/format/aviation-format';
import type { IconName } from '../../../shared/icons';
import { SHORTCUT_TARGETS, type PhaseProfile, type ShortcutId } from '../../phase';

/**
 * Pure view models of the Home dashboard (docs/architecture/17-pilot-ux-redesign.md §8.1): what
 * the pilot reads in two seconds, computed outside JSX so each rule is unit-tested.
 */

type Position = NonNullable<AircraftStateDto>['position'];
type Autoflight = NonNullable<AutoflightDto>;

export interface Readout {
  readonly label: string;
  readonly accessibleLabel: string;
  readonly value: string | null;
  readonly unit: string;
  /** ▲ / ▼ when climbing or descending faster than 300 fpm (ALT only). */
  readonly trend: '▲' | '▼' | null;
}

export const TREND_FPM = 300;

/** IAS, ALT, V/S, HDG, GS: the aircraft state row. `null` values show amber dashes. */
export function aircraftReadouts(position: Position | null): readonly Readout[] {
  const trend =
    position && Math.abs(position.verticalSpeed) > TREND_FPM
      ? position.verticalSpeed > 0
        ? '▲'
        : '▼'
      : null;
  return [
    {
      label: 'IAS',
      accessibleLabel: 'Indicated airspeed',
      value: position ? formatSpeed(position.indicatedAirspeed) : null,
      unit: 'kt',
      trend: null,
    },
    {
      label: 'ALT',
      accessibleLabel: 'Altitude',
      value: position ? formatAltitude(position.indicatedAltitude) : null,
      unit: 'ft',
      trend,
    },
    {
      label: 'V/S',
      accessibleLabel: 'Vertical speed',
      value: position ? formatVerticalSpeed(position.verticalSpeed) : null,
      unit: 'fpm',
      trend: null,
    },
    {
      label: 'HDG',
      accessibleLabel: 'Heading',
      value: position ? formatHeading(position.heading) : null,
      unit: '°',
      trend: null,
    },
    {
      label: 'GS',
      accessibleLabel: 'Ground speed',
      value: position ? formatSpeed(position.groundSpeed) : null,
      unit: 'kt',
      trend: null,
    },
  ];
}

export type AnnunciatorSummary = 'engaged' | 'armed' | 'off';

export interface AutoflightSummary {
  readonly buttons: readonly {
    readonly label: string;
    readonly name: string;
    readonly state: AnnunciatorSummary;
  }[];
  readonly targets: readonly {
    readonly label: string;
    /** Digits for a selected target, `null` for a managed one. */
    readonly value: string | null;
    readonly managed: boolean;
  }[];
}

/** AP1/AP2/A/THR/FD/LOC/APPR states, then the SPD/HDG/ALT targets (selected or managed). */
export function autoflightSummary(a: Autoflight): AutoflightSummary {
  const lit = (on: boolean): AnnunciatorSummary => (on ? 'engaged' : 'off');
  const athr: AnnunciatorSummary =
    a.autothrust === 'active' ? 'engaged' : a.autothrust === 'armed' ? 'armed' : 'off';
  const speed =
    a.speedUnit === 'mach'
      ? a.selectedMach === null
        ? null
        : a.selectedMach.toFixed(2).replace(/^0/, '')
      : a.selectedSpeed === null
        ? null
        : String(a.selectedSpeed);
  return {
    buttons: [
      { label: 'AP1', name: 'Autopilot 1', state: lit(a.ap1) },
      { label: 'AP2', name: 'Autopilot 2', state: lit(a.ap2) },
      { label: 'A/THR', name: 'Autothrust', state: athr },
      { label: 'FD', name: 'Flight directors', state: lit(a.flightDirector) },
      { label: 'LOC', name: 'Localizer', state: lit(a.loc) },
      { label: 'APPR', name: 'Approach', state: lit(a.appr) },
    ],
    targets: [
      {
        label: a.speedUnit === 'mach' ? 'MACH' : 'SPD',
        value: a.speedManaged ? null : speed,
        managed: a.speedManaged,
      },
      {
        label: 'HDG',
        value:
          a.headingManaged || a.selectedHeading === null
            ? null
            : String(a.selectedHeading).padStart(3, '0'),
        managed: a.headingManaged,
      },
      { label: 'ALT', value: formatAltitude(a.selectedAltitude), managed: a.altitudeManaged },
    ],
  };
}

/** What the progress bar needs of the flight plan. */
export interface RouteSummary {
  readonly origin: { readonly icao: string };
  readonly destination: { readonly icao: string };
  /** Origin to destination, without the missed approach. */
  readonly totalDistanceNm: number;
}

export interface ProgressView {
  readonly origin: string;
  readonly destination: string;
  /** 0 at the origin, 1 at the destination. */
  readonly fraction: number;
  readonly toGoNm: number | null;
  /** "15:02Z", from the ground speed; `null` below 60 kt or without progress. */
  readonly eta: string | null;
}

/** Below this ground speed an ETA is meaningless (taxi, holding on the ground). */
export const ETA_MIN_GS_KT = 60;

/** Origin → destination with the distance flown, the distance to go and the ETA. */
export function progressView(
  plan: RouteSummary | null,
  progress: FlightPlanProgressDto,
  position: Position | null,
  now: number,
): ProgressView | null {
  if (!plan) return null;
  const totalNm = plan.totalDistanceNm;
  const toGoNm = progress?.distanceToDestinationNm ?? null;
  const fraction =
    toGoNm === null || totalNm <= 0 ? 0 : Math.min(1, Math.max(0, 1 - toGoNm / totalNm));
  const gs = position?.groundSpeed ?? 0;
  const eta = toGoNm !== null && gs >= ETA_MIN_GS_KT ? zulu(now + (toGoNm / gs) * 3_600_000) : null;
  return {
    origin: plan.origin.icao,
    destination: plan.destination.icao,
    fraction,
    toGoNm: toGoNm === null ? null : Math.round(toGoNm),
    eta,
  };
}

const zulu = (at: number): string => {
  const date = new Date(at);
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}Z`;
};

export interface ShortcutKeyView {
  readonly label: string;
  readonly to: string;
  readonly icon: IconName;
}

/** The icon of each shortcut target: the same as on its page key and cards. */
export const SHORTCUT_ICONS: Readonly<Record<ShortcutId, IconName>> = {
  fcu: 'fcu',
  efis: 'efis',
  radio: 'radio',
  plan: 'flightPlan',
  vnav: 'vnav',
  map: 'map',
  overhead: 'overhead',
  engines: 'engines',
  controls: 'flightControls',
  brakes: 'brakes',
  lighting: 'lighting',
  taxi: 'taxi',
  services: 'services',
  checklist: 'checklist',
  perf: 'performance',
  wb: 'weightBalance',
  weather: 'weather',
  atis: 'atis',
};

/** Generic set when the phase is unknown (no aircraft yet). */
const DEFAULT_SHORTCUTS = ['fcu', 'checklist', 'map', 'radio'] as const;

/**
 * The four phase shortcuts, then RESUME to the last page used when it is not one of them. The
 * positions are fixed: a phase change swaps the content of a key, never its place.
 */
export function shortcutKeys(
  profile: PhaseProfile | null,
  lastPage: string | null,
): readonly ShortcutKeyView[] {
  const keys: ShortcutKeyView[] = (profile?.shortcuts ?? DEFAULT_SHORTCUTS).map((id) => ({
    label: SHORTCUT_TARGETS[id].label,
    to: SHORTCUT_TARGETS[id].to,
    icon: SHORTCUT_ICONS[id],
  }));
  if (lastPage && !keys.some((key) => lastPage.startsWith(key.to)))
    keys.push({ label: `RESUME ${pageLabel(lastPage)}`, to: lastPage, icon: 'next' });
  return keys;
}

/** "/flight/vnav" → "VNAV", "/ops/checklists/x" → "CHECKLISTS". */
const pageLabel = (path: string): string =>
  (path.split('/')[2] ?? '').replace(/-/g, ' ').toUpperCase();
