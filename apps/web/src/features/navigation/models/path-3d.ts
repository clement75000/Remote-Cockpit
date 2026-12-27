import {
  feet,
  feetToMeters,
  lowerLimitFt,
  positionAlongPlan,
  legStart,
  upperLimitFt,
  type FlightPlan,
  type Meters,
} from '@remote-cockpit/domain';
import type { VerticalProfileDto } from '@remote-cockpit/shared';
import {
  formatAltitudeConstraint,
  formatLevel,
  profileAltitudeAt,
  referenceSourceLabel,
} from '../../vnav';
import { isVectorLeg } from './flight-plan-format';
import { nearestCopy, toMercator, type MercatorPoint } from './mercator';

/**
 * The computed vertical path (FR-NAV-13, ADR-0025) placed over the route the map draws. Pure: the
 * server gives altitude against distance flown, the flight plan gives where that distance is.
 *
 * The map draws a leg as a straight line on the Mercator plane, while the distance along it is
 * measured on the great circle. The two are miles apart in the middle of a long leg, so every
 * point is moved from the great circle onto the drawn line: the curtain then stands on the route.
 */
export interface PathVertex extends MercatorPoint {
  readonly altitude: Meters;
}
/** An unbroken stretch of the path. */
export type PathSection = readonly PathVertex[];

export interface PathMarker extends MercatorPoint {
  readonly kind: 'toc' | 'tod' | 'bod';
  readonly label: string;
  readonly altitude: Meters;
}

/** An altitude constraint: a floor, a ceiling, or both. */
export interface PathGate extends MercatorPoint {
  readonly legIndex: number;
  readonly distanceNm: number;
  readonly label: string;
  readonly floor: Meters | null;
  readonly ceiling: Meters | null;
  readonly predicted: Meters;
  readonly met: boolean;
}

/** A point the ground route names: a waypoint without an altitude constraint, or a T/C or T/D of the plan. */
export interface PathFix extends MercatorPoint {
  readonly distanceNm: number;
  readonly ident: string;
}

export interface Path3d {
  readonly sections: readonly PathSection[];
  readonly markers: readonly PathMarker[];
  readonly gates: readonly PathGate[];
  /** Named on the ground. */
  readonly fixes: readonly PathFix[];
  /** Highest point of the path. */
  readonly top: Meters;
}

/** Between profile points a long leg gets a vertex at least this often, so the slope stays true. */
export const MAX_VERTEX_SPACING_NM = 25;

const MARKER_LABEL = { toc: 'T/C', tod: 'T/D', bod: 'BOD' } as const;

interface DrawnLeg {
  readonly index: number;
  readonly startNm: number;
  readonly endNm: number;
  readonly from: MercatorPoint;
  readonly to: MercatorPoint;
  /** Whether the map draws a line for it (see `flightPlanFeatures`). */
  readonly drawn: boolean;
}

/** The legs of the profile (no missed approach), end to end even across the 180° meridian. */
function drawnLegs(plan: FlightPlan): DrawnLeg[] {
  const legs: DrawnLeg[] = [];
  plan.legs.forEach((leg, index) => {
    if (leg.segment === 'missedApproach') return;
    const previous = legs.at(-1);
    const start = toMercator(legStart(plan, index));
    const from = previous ? { ...start, x: nearestCopy(start.x, previous.to.x) } : start;
    const end = toMercator(leg.to.position);
    const startNm = previous?.endNm ?? 0;
    legs.push({
      index,
      startNm,
      endNm: startNm + leg.distanceNm,
      from,
      to: { ...end, x: nearestCopy(end.x, from.x) },
      drawn: plan.legs[index - 1]?.discontinuityAfter !== true && !isVectorLeg(leg.legType),
    });
  });
  return legs;
}

/** Where the drawn leg is `nm` along the plan: the great-circle point, moved onto the line. */
function onLeg(plan: FlightPlan, leg: DrawnLeg, nm: number): MercatorPoint {
  if (nm <= leg.startNm) return leg.from;
  if (nm >= leg.endNm) return leg.to;
  const point = toMercator(positionAlongPlan(plan, nm));
  const dx = leg.to.x - leg.from.x;
  const dy = leg.to.y - leg.from.y;
  const length2 = dx * dx + dy * dy;
  if (length2 === 0) return leg.to;
  const px = nearestCopy(point.x, leg.from.x) - leg.from.x;
  const t = Math.max(0, Math.min(1, (px * dx + (point.y - leg.from.y) * dy) / length2));
  return { x: leg.from.x + t * dx, y: leg.from.y + t * dy };
}

/** Distances that need a vertex on a leg: its ends, the profile's break points, and in between. */
function vertexDistances(leg: DrawnLeg, points: VerticalProfileDto['points']): number[] {
  const stops = [
    leg.startNm,
    ...points.map((p) => p.distanceFromOriginNm).filter((nm) => nm > leg.startNm && nm < leg.endNm),
    leg.endNm,
  ];
  return stops.flatMap((nm, i) => {
    const next = stops[i + 1];
    if (next === undefined) return [nm];
    const steps = Math.max(1, Math.ceil((next - nm) / MAX_VERTEX_SPACING_NM));
    return Array.from({ length: steps }, (_, k) => nm + ((next - nm) * k) / steps);
  });
}

const altitudeM = (altitudeFt: number): Meters => feetToMeters(feet(altitudeFt));

function sectionsOf(
  plan: FlightPlan,
  legs: readonly DrawnLeg[],
  { points }: VerticalProfileDto,
): PathSection[] {
  const sections: PathVertex[][] = [];
  let open: PathVertex[] | null = null;
  for (const leg of legs) {
    if (!leg.drawn) {
      open = null;
      continue;
    }
    if (leg.endNm <= leg.startNm) continue;
    const vertices = vertexDistances(leg, points).map((nm) => ({
      ...onLeg(plan, leg, nm),
      altitude: altitudeM(profileAltitudeAt(points, nm)),
    }));
    if (open) open.push(...vertices.slice(1));
    else sections.push((open = vertices));
  }
  return sections;
}

/** The path of `profile` over `plan`, which it must have been computed from. */
export function buildPath3d(plan: FlightPlan, profile: VerticalProfileDto): Path3d {
  const legs = drawnLegs(plan);
  const at = (nm: number): MercatorPoint | null => {
    const leg = legs.find((l) => nm <= l.endNm) ?? legs.at(-1);
    return leg ? onLeg(plan, leg, nm) : null;
  };
  const limit = (altitudeFt: number | null): Meters | null =>
    altitudeFt === null ? null : altitudeM(altitudeFt);
  return {
    sections: sectionsOf(plan, legs, profile),
    markers: [profile.toc, profile.tod, profile.bod].flatMap((marker) => {
      const point = at(marker.distanceFromOriginNm);
      if (!point) return [];
      const label = `${MARKER_LABEL[marker.kind]} ${formatLevel(marker.altitudeFt)}`;
      return [{ ...point, kind: marker.kind, label, altitude: altitudeM(marker.altitudeFt) }];
    }),
    gates: profile.constraints.flatMap((c) => {
      const leg = legs.find((l) => l.index === c.legIndex);
      if (!leg || isVectorLeg(plan.legs[leg.index]?.legType ?? null)) return [];
      return [
        {
          ...leg.to,
          legIndex: c.legIndex,
          distanceNm: leg.endNm,
          label: `${c.ident} ${formatAltitudeConstraint(c.constraint)}`,
          floor: limit(lowerLimitFt(c.constraint)),
          ceiling: limit(upperLimitFt(c.constraint)),
          predicted: altitudeM(c.predictedAltitudeFt),
          met: c.met,
        },
      ];
    }),
    fixes: [
      ...plan.markers.map(({ kind, position, distanceFromOriginNm }) => ({
        ...toMercator(position),
        distanceNm: distanceFromOriginNm,
        // Beside the computed one, as on the side view.
        ident: `${referenceSourceLabel(plan.source)} ${MARKER_LABEL[kind]}`,
      })),
      ...legs.flatMap((leg) => {
        const planned = plan.legs[leg.index];
        const named =
          planned &&
          !isVectorLeg(planned.legType) &&
          !profile.constraints.some((c) => c.legIndex === leg.index);
        return named ? [{ ...leg.to, distanceNm: leg.endNm, ident: planned.to.ident }] : [];
      }),
    ],
    top: altitudeM(Math.max(0, ...profile.points.map((p) => p.altitudeFt))),
  };
}
