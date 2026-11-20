import { distanceBetween, initialBearing, type GeoPoint } from '@remote-cockpit/domain';
import type {
  Airport,
  AirportArea,
  AirportSourceData,
  HoldingPoint,
  Runway,
  RunwaySource,
  Stand,
  Taxiway,
} from './airport';
import { projectOnPolyline, projectionAt } from './planar';
import { formatDesignator, headingDifference, parseDesignator, runwayEnds } from './runway';
import { buildTaxiGraph, connectedComponentSizes } from './taxi-graph';

/** Widths used when the source omits them: ICAO code C/D values, typical for an A320. */
export const DEFAULT_WIDTH_M = { runway: 45, taxiway: 23, taxilane: 15 } as const;

/**
 * Runway-holding positions sit 90 m (code C, non-instrument) to about 120 m (CAT II/III) from the
 * centreline; 200 m leaves room for imperfect data without catching intermediate holds far away.
 */
export const HOLDING_POINT_RUNWAY_RADIUS_M = 200;

const METERS_TO_FEET = 1 / 0.3048;
/** 1e-7° is about 1 cm: below any source's accuracy, and keeps payloads compact. */
const round7 = (value: number): number => Math.round(value * 1e7) / 1e7;
const roundPoint = (p: GeoPoint): GeoPoint => ({ lat: round7(p.lat), lon: round7(p.lon) });
const roundLine = (line: readonly GeoPoint[]): GeoPoint[] => line.map(roundPoint);

function polylineLength(line: readonly GeoPoint[]): number {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1];
    const b = line[i];
    if (a && b) total += distanceBetween(a, b);
  }
  return total;
}

/** Unnamed runway fragments shorter than this are dropped (closed strips, mapping debris). */
export const MIN_UNNAMED_RUNWAY_M = 400;
/** Segments joined into one runway must touch (≤ 1 m) and be aligned (≤ 10°). */
const JOIN_DISTANCE_M = 1;
const JOIN_ANGLE_DEG = 10;

/** `27L/09R` and `09R/27L` are the same runway; `null` when the ref has no valid designator. */
function refKey(ref: string | null): string | null {
  const parts = (ref ?? '')
    .split('/')
    .map(parseDesignator)
    .filter((d) => d !== null)
    .map(formatDesignator)
    .sort();
  return parts.length > 0 ? parts.join('/') : null;
}

function joinLines(a: readonly GeoPoint[], b: readonly GeoPoint[]): GeoPoint[] | null {
  const a0 = a[0];
  const aN = a.at(-1);
  const b0 = b[0];
  const bN = b.at(-1);
  if (!a0 || !aN || !b0 || !bN) return null;
  const aligned = headingDifference(initialBearing(a0, aN), initialBearing(b0, bN));
  if (Math.min(aligned, 180 - aligned) > JOIN_ANGLE_DEG) return null;
  const near = (p: GeoPoint, q: GeoPoint) => distanceBetween(p, q) <= JOIN_DISTANCE_M;
  const reversed = [...b].reverse();
  if (near(aN, b0)) return [...a, ...b.slice(1)];
  if (near(aN, bN)) return [...a, ...reversed.slice(1)];
  if (near(a0, bN)) return [...b, ...a.slice(1)];
  if (near(a0, b0)) return [...reversed, ...a.slice(1)];
  return null;
}

/**
 * OSM maps one runway as several ways (displaced thresholds are separate, `runway=
 * displaced_threshold`). Joins pieces that touch end to end, are aligned and do not carry
 * conflicting designators, so each physical runway becomes one centreline.
 */
export function mergeRunwaySegments(sources: readonly RunwaySource[]): RunwaySource[] {
  const pool = [...sources];
  let joined = true;
  while (joined) {
    joined = false;
    for (let i = 0; i < pool.length && !joined; i += 1) {
      for (let j = i + 1; j < pool.length && !joined; j += 1) {
        const a = pool[i];
        const b = pool[j];
        if (!a || !b) continue;
        const keyA = refKey(a.ref);
        const keyB = refKey(b.ref);
        if (keyA !== null && keyB !== null && keyA !== keyB) continue;
        const centerline = joinLines(a.centerline, b.centerline);
        if (!centerline) continue;
        pool[i] = {
          id: a.id,
          ref: keyA !== null ? a.ref : b.ref,
          centerline,
          widthM: a.widthM ?? b.widthM,
          surface: a.surface ?? b.surface,
        };
        pool.splice(j, 1);
        joined = true;
      }
    }
  }
  return pool;
}

function buildRunways(data: AirportSourceData, warnings: string[]): Runway[] {
  const runways: Runway[] = [];
  for (const source of mergeRunwaySegments(data.runways)) {
    if (refKey(source.ref) === null && polylineLength(source.centerline) < MIN_UNNAMED_RUNWAY_M)
      continue;
    const centerline = roundLine(source.centerline);
    const first = centerline[0];
    const last = centerline.at(-1);
    if (!first || !last || centerline.length < 2) continue;
    const { ends, derived } = runwayEnds(source.ref, first, last);
    const name = `${ends[0].designator}/${ends[1].designator}`;
    if (derived) warnings.push(`Runway ${name}: designators derived from geometry`);
    runways.push({
      id: source.id,
      name,
      ends,
      centerline,
      widthM: source.widthM ?? DEFAULT_WIDTH_M.runway,
      lengthM: Math.round(polylineLength(centerline)),
      surface: source.surface,
    });
  }
  return runways;
}

/** The runway whose centreline is nearest, within `HOLDING_POINT_RUNWAY_RADIUS_M`. */
function protectedRunway(position: GeoPoint, runways: readonly Runway[]): string | null {
  const projection = projectionAt(position);
  const here = projection.toPlane(position);
  let best: { name: string; distance: number } | null = null;
  for (const runway of runways) {
    const hit = projectOnPolyline(here, runway.centerline.map(projection.toPlane));
    if (
      hit &&
      hit.distance <= HOLDING_POINT_RUNWAY_RADIUS_M &&
      (!best || hit.distance < best.distance)
    )
      best = { name: runway.name, distance: hit.distance };
  }
  return best?.name ?? null;
}

/**
 * Builds the airport model from provider data: names runway ends, links holding points to the
 * runway they protect, applies default widths and reports data quality (risk R6). Pure and
 * deterministic, so the same source data always yields the same airport.
 */
export function buildAirport(data: AirportSourceData): Airport {
  const warnings: string[] = [];
  const runways = buildRunways(data, warnings);

  const taxiways: Taxiway[] = data.taxiways
    .filter((t) => t.centerline.length >= 2)
    .map((t) => ({
      id: t.id,
      kind: t.kind,
      name: t.name,
      centerline: roundLine(t.centerline),
      widthM: t.widthM ?? DEFAULT_WIDTH_M[t.kind],
    }));
  const areas: AirportArea[] = data.areas
    .filter((a) => a.outline.length >= 3)
    .map((a) => ({ ...a, outline: roundLine(a.outline) }));
  const stands: Stand[] = data.stands.map((s) => ({ ...s, position: roundPoint(s.position) }));
  const holdingPoints: HoldingPoint[] = data.holdingPoints.map((h) => {
    const position = roundPoint(h.position);
    return { ...h, position, runway: protectedRunway(position, runways) };
  });

  const graph = buildTaxiGraph(taxiways, runways);
  const components = connectedComponentSizes(graph);
  const largest = components[0] ?? 0;
  const unnamedTaxiways = taxiways.filter((t) => t.kind === 'taxiway' && t.name === null).length;

  if (runways.length === 0) warnings.push('No runways in the source data');
  if (taxiways.length === 0) warnings.push('No taxiways in the source data');
  if (graph.nodes.length > 0 && largest / graph.nodes.length < 0.9)
    warnings.push('Taxiway network is fragmented: some taxiways are not connected');

  return {
    icao: data.icao,
    iata: data.iata,
    name: data.name,
    reference: roundPoint(data.reference),
    elevationFt: data.elevationM === null ? null : Math.round(data.elevationM * METERS_TO_FEET),
    runways,
    taxiways,
    areas,
    stands,
    holdingPoints,
    hotspots: data.hotspots.map((h) => ({ ...h, position: roundPoint(h.position) })),
    source: data.source,
    quality: {
      unnamedTaxiways,
      taxiGraphComponents: components.length,
      largestComponentShare:
        graph.nodes.length === 0 ? 0 : Math.round((largest / graph.nodes.length) * 1000) / 1000,
      warnings,
    },
  };
}
