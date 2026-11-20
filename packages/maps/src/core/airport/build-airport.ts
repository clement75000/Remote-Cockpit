import { distanceBetween, type GeoPoint } from '@remote-cockpit/domain';
import type {
  Airport,
  AirportArea,
  AirportSourceData,
  HoldingPoint,
  Runway,
  Stand,
  Taxiway,
} from './airport';
import { projectOnPolyline, projectionAt } from './planar';
import { runwayEnds } from './runway';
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

function buildRunways(data: AirportSourceData, warnings: string[]): Runway[] {
  const runways: Runway[] = [];
  for (const source of data.runways) {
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
