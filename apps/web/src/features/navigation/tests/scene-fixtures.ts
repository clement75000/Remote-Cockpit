import {
  buildFlightPlan,
  computeVerticalProfile,
  type Constraint,
  type FlightPlan,
  type FlightPlanWaypointInput,
  type LegSegment,
} from '@remote-cockpit/domain';
import { verticalProfileDtoSchema, type VerticalProfileDto } from '@remote-cockpit/shared';
import { mercatorPerMeter, mercatorPerPixel, toMercator } from '../models/mercator';
import type { SceneFrame } from '../models/scene-projection';

/** Flight plans, profiles and cameras for the tests of the 3D vertical path. */

interface Fix {
  readonly ident: string;
  readonly at: readonly [lat: number, lon: number];
  readonly segment?: LegSegment;
  readonly constraints?: readonly Constraint[];
  readonly legType?: string;
  readonly discontinuityAfter?: boolean;
}

const airport = (icao: string, [lat, lon]: readonly [number, number]) => ({
  icao,
  name: null,
  position: { lat, lon },
  runway: null,
  elevationFt: 0,
});

/** A plan at FL350 from the first fix to the last one before the missed approach. */
export function planOf(origin: Fix, ...fixes: readonly Fix[]): FlightPlan {
  const last = fixes.findLast((f) => f.segment !== 'missedApproach') ?? origin;
  return buildFlightPlan({
    id: 'plan-1',
    source: 'fms',
    importedAt: 0,
    callsign: null,
    origin: airport(origin.ident, origin.at),
    destination: airport(last.ident, last.at),
    alternate: null,
    cruiseAltitudeFt: 35_000,
    route: '',
    approach: null,
    waypoints: fixes.map(
      ({ ident, at: [lat, lon], segment = 'enroute', ...rest }): FlightPlanWaypointInput => ({
        ident,
        name: null,
        kind: 'fix',
        position: { lat, lon },
        via: null,
        segment,
        plannedAltitudeFt: null,
        ...rest,
      }),
    ),
  });
}

/** As the web receives it: parsed with the wire contract. */
export function profileOf(plan: FlightPlan): VerticalProfileDto {
  const result = computeVerticalProfile(plan);
  if (!result.ok) throw new Error(result.error.kind);
  return verticalProfileDtoSchema.parse(result.value);
}

export interface TestCamera {
  readonly center: readonly [lat: number, lon: number];
  readonly zoom?: number;
  readonly bearing?: number;
  readonly pitch?: number;
  readonly width?: number;
  readonly height?: number;
  /** Altitude at the middle of the map, in metres, as drawn. */
  readonly elevation?: number;
  readonly exaggeration?: number;
}

/** The frame MapLibre would draw for a camera: its matrix, from the geometry of a pinhole. */
export function frameOf(camera: TestCamera): SceneFrame {
  const { center, zoom = 10, bearing = 0, pitch = 60, exaggeration = 1, elevation = 0 } = camera;
  const { width = 1000, height = 600 } = camera;
  const middle = toMercator({ lat: center[0], lon: center[1] });
  const pixel = mercatorPerPixel(zoom);
  const perMeter = mercatorPerMeter(center[0]);
  const distance = 1.5 * height;
  const radians = Math.PI / 180;
  const [sinB, cosB] = [Math.sin(bearing * radians), Math.cos(bearing * radians)];
  const [sinP, cosP] = [Math.sin(pitch * radians), Math.cos(pitch * radians)];
  // Factors of x, y and z (Mercator, relative to the middle) in clip x, y, z and w.
  const rows = [
    [cosB, sinB, 0].map((v) => (v / pixel) * ((2 * distance) / width)),
    [sinB * cosP, -cosB * cosP, sinP].map((v) => (v / pixel) * ((2 * distance) / height)),
    [0, 0, 0],
    [sinB * sinP, -cosB * sinP, -cosP].map((v) => v / pixel),
  ];
  const target = [middle.x, middle.y, elevation * perMeter];
  const constant = rows.map(
    (row, i) => (i === 3 ? distance : 0) - row.reduce((sum, v, k) => sum + v * (target[k] ?? 0), 0),
  );
  const columns = [0, 1, 2].flatMap((k) => rows.map((row) => row[k] ?? 0));
  return {
    matrix: [...columns, ...constant],
    zPerMeter: perMeter * exaggeration,
    centerX: middle.x,
    pixel,
    width,
    height,
  };
}
