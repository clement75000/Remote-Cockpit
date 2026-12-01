import type { FlightPlanImportError, PlanFileParser } from '@remote-cockpit/application';
import type {
  FlightPlanAirportInput,
  FlightPlanInput,
  FlightPlanWaypointInput,
  GeoPoint,
  LegSegment,
  WaypointKind,
} from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';

/**
 * MSFS flight plan file (`.pln`, AceXML) → flight plan input. Written by the MSFS World Map,
 * Little Navmap, SimBrief and others. The format is small and flat, so it is read with targeted
 * patterns rather than a full XML parser; anything malformed is rejected, never guessed.
 *
 *   <FlightPlan.FlightPlan>
 *     <CruisingAlt>35000</CruisingAlt> <DepartureID>LFPG</DepartureID> ...
 *     <ATCWaypoint id="OPALE">
 *       <ATCWaypointType>Intersection</ATCWaypointType>
 *       <WorldPosition>N49° 54' 22.00",E2° 1' 3.00",+000000.00</WorldPosition>
 *       <ATCAirway>UN859</ATCAirway> <DepartureFP>OPAL5A</DepartureFP> ...
 */
type ParseResult<T> = Result<T, FlightPlanImportError>;
const invalid = (reason: string): ParseResult<never> => err({ kind: 'invalidPlanFile', reason });

/**
 * Each `<name …>body</name>` element in `xml`, case-insensitive, without nesting. Found by scanning
 * (indexOf and simple regexes) rather than one regex with backtracking, so a crafted file can't
 * make it run in polynomial time: unterminated tags stop the scan.
 */
function* elements(
  xml: string,
  name: string,
): Generator<{ readonly attributes: string; readonly body: string }, void, undefined> {
  const open = new RegExp(`<${name}(?=[\\s>/])`, 'gi');
  const close = new RegExp(`</${name}>`, 'gi');
  for (let start = open.exec(xml); start; start = open.exec(xml)) {
    const tagEnd = xml.indexOf('>', open.lastIndex);
    if (tagEnd < 0) return;
    close.lastIndex = tagEnd + 1;
    const end = close.exec(xml);
    if (!end) return;
    yield { attributes: xml.slice(open.lastIndex, tagEnd), body: xml.slice(tagEnd + 1, end.index) };
    open.lastIndex = close.lastIndex;
  }
}

const tag = (xml: string, name: string): string | null => {
  const match = new RegExp(`<${name}>([^<]*)</${name}>`, 'i').exec(xml);
  const value = match?.[1]?.trim();
  return value ? decodeEntities(value) : null;
};

const decodeEntities = (value: string): string =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** `N49° 0' 35.08"` → 49.00974. The degree sign may be missing or mis-encoded: any separator. */
function coordinate(part: string, positive: string, negative: string): number | null {
  const match = /^\s*([NSEW])\s*(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/i.exec(part);
  if (!match?.[1] || !match[2] || !match[3] || !match[4]) return null;
  const hemisphere = match[1].toUpperCase();
  if (hemisphere !== positive && hemisphere !== negative) return null;
  const value = Number(match[2]) + Number(match[3]) / 60 + Number(match[4]) / 3600;
  return hemisphere === negative ? -value : value;
}

/** `N49° 0' 35.08",E2° 32' 52.79",+000392.00` → position and elevation (feet). */
export function parseWorldPosition(
  value: string,
): { readonly position: GeoPoint; readonly elevationFt: number | null } | null {
  const [latPart, lonPart, altPart] = value.split(',');
  if (!latPart || !lonPart) return null;
  const lat = coordinate(latPart, 'N', 'S');
  const lon = coordinate(lonPart, 'E', 'W');
  if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const elevation = altPart === undefined ? NaN : Number.parseFloat(altPart);
  return {
    position: { lat, lon },
    elevationFt: Number.isFinite(elevation) ? Math.round(elevation) : null,
  };
}

function kindOf(type: string | null): WaypointKind {
  switch (type?.toLowerCase() ?? '') {
    case 'airport':
      return 'airport';
    case 'vor':
    case 'ndb':
      return 'navaid';
    case 'user':
      return 'latLon';
    default:
      return 'fix';
  }
}

const runwayOf = (number: string | null, designator: string | null): string | null => {
  if (!number) return null;
  const suffix = { LEFT: 'L', RIGHT: 'R', CENTER: 'C' }[designator?.toUpperCase() ?? ''] ?? '';
  return `${number.padStart(2, '0')}${suffix}`;
};

interface PlanWaypoint {
  readonly ident: string;
  readonly kind: WaypointKind;
  readonly position: GeoPoint;
  readonly elevationFt: number | null;
  readonly airway: string | null;
  readonly departure: string | null;
  readonly arrival: string | null;
  readonly approach: string | null;
  readonly runway: string | null;
}

function waypoints(xml: string): ParseResult<PlanWaypoint[]> {
  const result: PlanWaypoint[] = [];
  for (const { attributes, body } of elements(xml, 'ATCWaypoint')) {
    const world = tag(body, 'WorldPosition');
    const where = world ? parseWorldPosition(world) : null;
    const ident = tag(body, 'ICAOIdent') ?? /\bid="([^"]*)"/i.exec(attributes)?.[1]?.trim() ?? '';
    if (!where || !ident) return invalid(`waypoint "${ident || '?'}" has no valid position`);
    result.push({
      ident: ident.toUpperCase(),
      kind: kindOf(tag(body, 'ATCWaypointType')),
      position: where.position,
      elevationFt: where.elevationFt,
      airway: tag(body, 'ATCAirway'),
      departure: tag(body, 'DepartureFP'),
      arrival: tag(body, 'ArrivalFP'),
      approach: tag(body, 'ApproachTypeFP'),
      runway: runwayOf(tag(body, 'RunwayNumberFP'), tag(body, 'RunwayDesignatorFP')),
    });
  }
  return ok(result);
}

/** ICAO route string from the waypoints: an airway is written once, with its exit fix. */
function routeString(points: readonly PlanWaypoint[]): string {
  const tokens: string[] = [];
  points.forEach((point, i) => {
    const via = point.departure ?? point.arrival ?? point.airway;
    if (via && tokens.at(-1) !== via) tokens.push(via);
    const next = points[i + 1];
    const nextVia = next ? (next.departure ?? next.arrival ?? next.airway) : null;
    if (!via || nextVia !== via) tokens.push(point.ident);
  });
  return tokens.join(' ');
}

export const parseMsfsPlanFile: PlanFileParser = (content, now) => {
  const [planElement] = elements(content, 'FlightPlan\\.FlightPlan');
  const plan = planElement?.body;
  if (!plan) return invalid('not an MSFS flight plan (.pln) file');
  const parsed = waypoints(plan);
  if (!parsed.ok) return parsed;
  const points = parsed.value;
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 2 || first.kind !== 'airport' || last.kind !== 'airport')
    return invalid('the plan must start and end at an airport');

  const departureRunway =
    points.find((p) => p.departure && p.runway)?.runway ??
    /RUNWAY\s+(\d{1,2}[LRC]?)/i.exec(tag(plan, 'DeparturePosition') ?? '')?.[1] ??
    null;
  const arrivalRunway = points.find((p) => (p.arrival ?? p.approach) && p.runway)?.runway ?? null;
  const origin: FlightPlanAirportInput = {
    icao: first.ident,
    name: tag(plan, 'DepartureName'),
    position: first.position,
    runway: departureRunway,
    elevationFt: first.elevationFt,
  };
  const destination: FlightPlanAirportInput = {
    icao: last.ident,
    name: tag(plan, 'DestinationName'),
    position: last.position,
    runway: arrivalRunway,
    elevationFt: last.elevationFt,
  };

  const inner = points.slice(1, -1);
  let seenEnroute = false;
  const legs: FlightPlanWaypointInput[] = inner.map((point) => {
    let segment: LegSegment = 'enroute';
    if (point.departure && !seenEnroute) segment = 'sid';
    else if (point.approach) segment = 'approach';
    else if (point.arrival) segment = 'star';
    else seenEnroute = true;
    return {
      ident: point.ident,
      name: null,
      kind: point.kind,
      position: point.position,
      via: point.departure ?? point.arrival ?? point.approach ?? point.airway,
      segment,
      plannedAltitudeFt: null,
    };
  });
  legs.push({
    ident: destination.icao,
    name: destination.name,
    kind: 'airport',
    position: destination.position,
    via: null,
    segment: 'destination',
    plannedAltitudeFt: destination.elevationFt,
  });

  const cruise = Number.parseFloat(tag(plan, 'CruisingAlt') ?? '');
  const approachPoint = inner.find((p) => p.approach);
  return ok<FlightPlanInput>({
    id: `pln-${origin.icao}-${destination.icao}-${String(now)}`,
    source: 'planFile',
    importedAt: now,
    callsign: null,
    origin,
    destination,
    alternate: null,
    cruiseAltitudeFt: Number.isFinite(cruise) && cruise > 0 ? Math.round(cruise) : null,
    route: routeString(inner),
    approach: approachPoint
      ? `${approachPoint.approach ?? ''} ${approachPoint.runway ?? ''}`.trim()
      : null,
    waypoints: legs,
  });
};
