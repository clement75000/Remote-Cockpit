import type { AircraftStateDto, SystemsDto } from '@remote-cockpit/shared';
import {
  formatAltitude,
  formatHeading,
  formatSpeed,
  formatVerticalSpeed,
} from '../../shared/format/aviation-format';
import { gearIndication } from '../../shared/format/landing-gear';

/**
 * Pure view model of the bottom instrument bar: the few indications a pilot must see on every
 * page. Severity carries meaning (aviation status colours) and is never decorative.
 */
export type IndicatorSeverity = 'normal' | 'caution' | 'warning' | 'neutral';

export interface BarIndicator {
  readonly id: string;
  readonly label: string;
  readonly accessibleLabel: string;
  /** `null` = no valid data, shown as amber dashes. */
  readonly value: string | null;
  readonly severity: IndicatorSeverity;
}

/**
 * Fixed value slot, in characters, sized for the widest expected reading (`+6 000` fpm,
 * `41 000` ft, `FULL`), so the bar never shifts as a sign or a digit comes and goes.
 */
export const SLOT_WIDTH: Readonly<Record<string, number>> = {
  ias: 3,
  alt: 6,
  vs: 6,
  hdg: 3,
  gs: 3,
  gear: 4,
  flaps: 4,
  splr: 4,
  brk: 3,
  'a/brk': 3,
  eng: 3,
  n1: 9,
  wpt: 11,
};

/** Slot width of an indicator: its fixed width, or its own length when it has none (FIRE). */
export const slotWidth = (indicator: BarIndicator): number =>
  Math.max(SLOT_WIDTH[indicator.id] ?? 0, (indicator.value ?? '---').length);

type State = NonNullable<AircraftStateDto>;
type Systems = NonNullable<SystemsDto>;

const FLAPS_LABELS: Readonly<Record<Systems['flightControls']['flaps'], string>> = {
  '0': '0',
  '1': '1',
  '2': '2',
  '3': '3',
  full: 'FULL',
};

/** Flight readouts: IAS, ALT, V/S, HDG, GS. Stale or missing data gives `null` values. */
export function flightIndicators(state: State | null): readonly BarIndicator[] {
  const p = state?.position ?? null;
  const ind = (id: string, label: string, name: string, value: string | null): BarIndicator => ({
    id,
    label,
    accessibleLabel: name,
    value,
    severity: 'neutral',
  });
  return [
    ind('ias', 'IAS', 'Indicated airspeed, knots', p ? formatSpeed(p.indicatedAirspeed) : null),
    ind('alt', 'ALT', 'Altitude, feet', p ? formatAltitude(p.indicatedAltitude) : null),
    ind(
      'vs',
      'V/S',
      'Vertical speed, feet per minute',
      p ? formatVerticalSpeed(p.verticalSpeed) : null,
    ),
    ind('hdg', 'HDG', 'Heading', p ? formatHeading(p.heading) : null),
    ind('gs', 'GS', 'Ground speed, knots', p ? formatSpeed(p.groundSpeed) : null),
  ];
}

/** Configuration and alerts: fire, landing gear, flaps, spoilers, parking brake, autobrake, engines. */
export function systemIndicators(
  systems: Systems | null,
  onGround: boolean | null,
): readonly BarIndicator[] {
  if (!systems) {
    return ['GEAR', 'FLAPS', 'SPLR', 'BRK', 'A/BRK', 'ENG', 'N1'].map((label) => ({
      id: label.toLowerCase(),
      label,
      accessibleLabel: label,
      value: null,
      severity: 'neutral',
    }));
  }
  const { flightControls, ground, engines, fire } = systems;
  const fires = Object.entries(fire)
    .filter(([, on]) => on)
    .map(([zone]) => zone.toUpperCase());
  const running = [engines.engine1, engines.engine2].filter((e) => e.state === 'running').length;
  const spoilers = flightControls.speedbrake;
  const indicators: BarIndicator[] = [];
  if (fires.length > 0) {
    indicators.push({
      id: 'fire',
      label: 'FIRE',
      accessibleLabel: `Fire warning: ${fires.join(', ')}`,
      value: fires.join(' '),
      severity: 'warning',
    });
  }
  const gear = gearIndication(flightControls.landingGear);
  indicators.push(
    {
      id: 'gear',
      label: 'GEAR',
      accessibleLabel: gear.accessibleLabel,
      value: gear.value,
      // Gear up on the ground is abnormal; otherwise green when down, amber in transit.
      severity: gear.value === 'UP' && onGround === true ? 'warning' : gear.severity,
    },
    {
      id: 'flaps',
      label: 'FLAPS',
      accessibleLabel: 'Flaps',
      value: FLAPS_LABELS[flightControls.flaps],
      severity: 'neutral',
    },
    {
      id: 'splr',
      label: 'SPLR',
      accessibleLabel: 'Speedbrake and ground spoilers',
      value:
        spoilers.handle > 0
          ? `${Math.round(spoilers.handle)}%`
          : spoilers.groundSpoilersArmed
            ? 'ARM'
            : 'RET',
      // Speedbrake out in the air is worth a glance; armed is the expected landing state.
      severity:
        spoilers.handle > 0 && onGround === false
          ? 'caution'
          : spoilers.groundSpoilersArmed
            ? 'normal'
            : 'neutral',
    },
    {
      id: 'brk',
      label: 'BRK',
      accessibleLabel: 'Parking brake',
      value: ground.parkingBrake ? 'SET' : 'REL',
      // Parking brake set while airborne is abnormal.
      severity: ground.parkingBrake ? (onGround === false ? 'warning' : 'caution') : 'neutral',
    },
    {
      id: 'a/brk',
      label: 'A/BRK',
      accessibleLabel: 'Autobrake',
      value: ground.autobrake.toUpperCase(),
      severity: ground.autobrake === 'off' ? 'neutral' : 'normal',
    },
    {
      id: 'eng',
      label: 'ENG',
      accessibleLabel: 'Engines running',
      value: `${running}/2`,
      severity: running === 2 ? 'normal' : onGround === false ? 'warning' : 'neutral',
    },
  );
  indicators.push(n1Indicator(engines));
  return indicators;
}

/** N1 of both engines, e.g. `19.5 82.0`. A stopped engine reads 0.0. */
function n1Indicator(engines: Systems['engines']): BarIndicator {
  const n1a = engines.engine1.n1.toFixed(1);
  const n1b = engines.engine2.n1.toFixed(1);
  return {
    id: 'n1',
    label: 'N1',
    accessibleLabel: `N1 percent: engine 1 ${n1a}, engine 2 ${n1b}`,
    value: `${n1a} ${n1b}`,
    severity: 'neutral',
  };
}

/** TO waypoint and its distance, e.g. `LACOU 12.4`. No plan: a plain dash, not an amber fault. */
export function waypointIndicator(
  waypoint: { readonly ident: string; readonly distanceNm: number } | null,
): BarIndicator {
  return {
    id: 'wpt',
    label: 'TO',
    accessibleLabel: waypoint
      ? `Next waypoint ${waypoint.ident}, ${waypoint.distanceNm.toFixed(1)} nautical miles`
      : 'Next waypoint: no active flight plan',
    value: waypoint ? `${waypoint.ident} ${waypoint.distanceNm.toFixed(1)}` : '—',
    severity: 'neutral',
  };
}
