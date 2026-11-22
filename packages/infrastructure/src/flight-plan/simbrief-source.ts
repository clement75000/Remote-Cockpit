import { z } from 'zod';
import type {
  FlightPlanImportError,
  SimBriefPilot,
  SimBriefSource,
} from '@remote-cockpit/application';
import type {
  FlightPlanAirportInput,
  FlightPlanInput,
  FlightPlanWaypointInput,
  LegSegment,
  Ofp,
  PlannedLoad,
  WaypointKind,
} from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';

/**
 * SimBrief OFP adapter (anti-corruption layer): the latest flight plan a pilot generated on
 * SimBrief → flight plan input. Uses the public fetcher API with `json=v2`
 * (https://forum.navigraph.com/docs?topic=simbrief). Only the fields used are validated. The JSON
 * is converted from XML, so values arrive as strings, single-element lists may arrive as an object,
 * and an empty element arrives as `{}` rather than `""`; all three are accepted.
 */
export const DEFAULT_SIMBRIEF_URL = 'https://www.simbrief.com/api/xml.fetcher.php';

/*
 * The XML quirks are normalised with `preprocess` rather than unions: a failed union reports only
 * one branch, which hides the offending field; this way errors keep their full path.
 */
const isEmptyElement = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).length === 0;
/** An empty XML element (`<plan_rwy/>`) serialised as `{}`: treated as absent. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (isEmptyElement(value) ? undefined : value), schema.optional());
const text = z.union([z.string(), z.number()]).transform(String);
const optionalText = optional(text);
const number = z.union([z.string(), z.number()]).transform(Number).pipe(z.number());
const optionalNumber = optional(number);
/**
 * OFP figures shown for information only (Phase 12): an unreadable value (`""`, `N/A`, a nested
 * element) is treated as absent rather than failing the whole import.
 */
const readableNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};
const infoNumber = z.preprocess(readableNumber, z.number().optional());
const infoText = z.preprocess(
  (value) => (typeof value === 'string' || typeof value === 'number' ? String(value) : undefined),
  z.string().optional(),
);
/** A list, which XML→JSON turns into a bare object when it has a single element. */
const listOf = <T extends z.ZodType>(item: T) =>
  z.preprocess((value): unknown => (Array.isArray(value) ? value : [value]), z.array(item));

const airportSchema = z.object({
  icao_code: text,
  name: optionalText,
  pos_lat: number,
  pos_long: number,
  plan_rwy: optionalText,
  elevation: optionalNumber,
  trans_alt: infoNumber,
  trans_level: infoNumber,
});

const fixSchema = z.object({
  ident: text,
  name: optionalText,
  type: optionalText,
  pos_lat: number,
  pos_long: number,
  via_airway: optionalText,
  is_sid_star: optionalText,
  altitude_feet: optionalNumber,
});

const ofpSchema = z.object({
  fetch: z.object({ status: z.string() }),
  params: z
    .object({ request_id: optionalText, time_generated: optionalText, units: optionalText })
    .partial()
    .optional(),
  weights: z
    .object({
      pax_count: optionalNumber,
      pax_weight: optionalNumber,
      bag_weight: optionalNumber,
      cargo: optionalNumber,
      est_zfw: infoNumber,
      max_zfw: infoNumber,
      est_tow: infoNumber,
      max_tow: infoNumber,
      est_ldw: infoNumber,
      max_ldw: infoNumber,
    })
    .partial()
    .optional(),
  fuel: z
    .object({
      plan_ramp: optionalNumber,
      taxi: optionalNumber,
      enroute_burn: optionalNumber,
      contingency: infoNumber,
      alternate_burn: infoNumber,
      reserve: infoNumber,
      extra: infoNumber,
      min_takeoff: infoNumber,
      plan_takeoff: infoNumber,
      plan_landing: infoNumber,
    })
    .partial()
    .optional(),
  general: z
    .object({
      icao_airline: optionalText,
      flight_number: optionalText,
      route: optionalText,
      initial_altitude: optionalNumber,
      costindex: infoNumber,
      avg_wind_comp: infoNumber,
      air_distance: infoNumber,
    })
    .partial()
    .optional(),
  aircraft: z.object({ icaocode: infoText, reg: infoText }).partial().optional(),
  times: z
    .object({
      est_time_enroute: infoNumber,
      sched_out: infoNumber,
      sched_in: infoNumber,
    })
    .partial()
    .optional(),
  weather: z
    .object({
      orig_metar: infoText,
      orig_taf: infoText,
      dest_metar: infoText,
      dest_taf: infoText,
      altn_metar: infoText,
      altn_taf: infoText,
    })
    .partial()
    .optional(),
  origin: airportSchema,
  destination: airportSchema,
  alternate: optional(listOf(airportSchema)),
  // `json=v2` sends the fixes as an array directly; the XML-shaped form wraps them in `{ fix }`.
  navlog: optional(
    z.preprocess(
      (value): unknown => (Array.isArray(value) ? { fix: value } : value),
      z.object({ fix: optional(listOf(fixSchema)) }),
    ),
  ),
});

/** Names the first offending field, so a format change is diagnosable from the UI message. */
function describeIssue(error: z.ZodError): string {
  const [issue] = error.issues;
  if (!issue) return 'unexpected SimBrief OFP format';
  const path = issue.path.map(String).join('.');
  return `unexpected SimBrief OFP format at ${path || '(root)'}: ${issue.message}`;
}
type SimBriefOfp = z.infer<typeof ofpSchema>;
type Fix = z.infer<typeof fixSchema>;

const clean = (value: string | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? null : trimmed;
};

function airport(raw: z.infer<typeof airportSchema>): FlightPlanAirportInput {
  return {
    icao: raw.icao_code.toUpperCase(),
    name: clean(raw.name),
    position: { lat: raw.pos_lat, lon: raw.pos_long },
    runway: clean(raw.plan_rwy),
    elevationFt: raw.elevation ?? null,
  };
}

function kindOf(type: string | undefined): WaypointKind {
  switch (type?.toLowerCase() ?? '') {
    case 'apt':
      return 'airport';
    case 'vor':
    case 'ndb':
    case 'vor-dme':
    case 'dme':
      return 'navaid';
    case 'ltlg':
      return 'latLon';
    default:
      return 'fix';
  }
}

const isMarker = (fix: Fix): boolean => fix.ident === 'TOC' || fix.ident === 'TOD';

const KG_PER_LB = 0.45359237;

const massToKg = (ofp: SimBriefOfp) => {
  const factor = /lb/i.test(ofp.params?.units ?? 'kgs') ? KG_PER_LB : 1;
  return (value: number | undefined): number | null =>
    value === undefined || !Number.isFinite(value) ? null : Math.round(value * factor);
};
const finite = (value: number | undefined): number | null =>
  value === undefined || !Number.isFinite(value) ? null : value;

/** The OFP figures the viewer and the briefings use (masses in kg, times in ms). */
export function ofpOf(ofp: SimBriefOfp): Ofp {
  const kg = massToKg(ofp);
  const { fuel, weights, general, times, weather } = ofp;
  const epoch = (seconds: number | undefined) =>
    finite(seconds) === null ? null : (seconds ?? 0) * 1000;
  const enroute = finite(times?.est_time_enroute);
  return {
    aircraftIcao: clean(ofp.aircraft?.icaocode),
    registration: clean(ofp.aircraft?.reg),
    costIndex: finite(general?.costindex),
    avgWindComponentKt: finite(general?.avg_wind_comp),
    airDistanceNm: finite(general?.air_distance),
    enrouteTimeMin: enroute === null ? null : Math.round(enroute / 60),
    scheduledOut: epoch(times?.sched_out),
    scheduledIn: epoch(times?.sched_in),
    fuel: {
      blockKg: kg(fuel?.plan_ramp),
      taxiKg: kg(fuel?.taxi),
      tripKg: kg(fuel?.enroute_burn),
      contingencyKg: kg(fuel?.contingency),
      alternateKg: kg(fuel?.alternate_burn),
      finalReserveKg: kg(fuel?.reserve),
      extraKg: kg(fuel?.extra),
      minTakeoffKg: kg(fuel?.min_takeoff),
      takeoffKg: kg(fuel?.plan_takeoff),
      landingKg: kg(fuel?.plan_landing),
    },
    weights: {
      zeroFuelKg: kg(weights?.est_zfw),
      maxZeroFuelKg: kg(weights?.max_zfw),
      takeoffKg: kg(weights?.est_tow),
      maxTakeoffKg: kg(weights?.max_tow),
      landingKg: kg(weights?.est_ldw),
      maxLandingKg: kg(weights?.max_ldw),
    },
    originTransition: {
      altitudeFt: finite(ofp.origin.trans_alt),
      levelFt: finite(ofp.origin.trans_level),
    },
    destinationTransition: {
      altitudeFt: finite(ofp.destination.trans_alt),
      levelFt: finite(ofp.destination.trans_level),
    },
    originWeather: { metar: clean(weather?.orig_metar), taf: clean(weather?.orig_taf) },
    destinationWeather: { metar: clean(weather?.dest_metar), taf: clean(weather?.dest_taf) },
    alternateWeather: { metar: clean(weather?.altn_metar), taf: clean(weather?.altn_taf) },
  };
}

/**
 * The OFP's load figures in kg (`params.units` is `kgs` or `lbs`). SimBrief's passenger weight
 * includes the baggage; the loadsheet loads the baggage in the holds, so it is split off.
 */
export function plannedLoadOf(ofp: SimBriefOfp): PlannedLoad | null {
  const { weights, fuel } = ofp;
  const pax = weights?.pax_count;
  const block = fuel?.plan_ramp;
  if (pax === undefined || block === undefined) return null;
  const toKg = (value: number | undefined) =>
    Math.round(Math.max(0, value ?? 0) * (/lb/i.test(ofp.params?.units ?? 'kgs') ? KG_PER_LB : 1));
  const baggage = toKg(weights?.bag_weight);
  return {
    passengers: Math.max(0, Math.round(pax)),
    passengerMassKg: toKg((weights?.pax_weight ?? 0) - (weights?.bag_weight ?? 0)),
    baggageMassKg: baggage,
    freightKg: toKg(weights?.cargo),
    blockFuelKg: toKg(block),
    taxiFuelKg: toKg(fuel?.taxi),
    tripFuelKg: toKg(fuel?.enroute_burn),
  };
}

/** OFP → plan input. SID/STAR fixes are flagged `is_sid_star`; which one depends on position. */
export function mapOfp(ofp: SimBriefOfp, now: number): FlightPlanInput {
  const origin = airport(ofp.origin);
  const destination = airport(ofp.destination);
  const fixes = ofp.navlog?.fix ?? [];
  const waypoints: FlightPlanWaypointInput[] = [];
  let enrouteSeen = false;
  for (const fix of fixes) {
    if (isMarker(fix)) continue;
    const isDestination =
      fix.ident.toUpperCase() === destination.icao && kindOf(fix.type) === 'airport';
    const procedure = fix.is_sid_star === '1';
    let segment: LegSegment;
    if (isDestination) segment = 'destination';
    else if (procedure) segment = enrouteSeen ? 'star' : 'sid';
    else {
      segment = 'enroute';
      enrouteSeen = true;
    }
    const via = clean(fix.via_airway);
    waypoints.push({
      ident: fix.ident,
      name: clean(fix.name),
      kind: kindOf(fix.type),
      position: { lat: fix.pos_lat, lon: fix.pos_long },
      via: via === null || via.toUpperCase() === 'DCT' ? null : via,
      segment,
      plannedAltitudeFt: fix.altitude_feet ?? null,
    });
  }
  if (waypoints.at(-1)?.segment !== 'destination')
    waypoints.push({
      ident: destination.icao,
      name: destination.name,
      kind: 'airport',
      position: destination.position,
      via: null,
      segment: 'destination',
      plannedAltitudeFt: destination.elevationFt,
    });

  const airline = clean(ofp.general?.icao_airline);
  const flightNumber = clean(ofp.general?.flight_number);
  const [alternate] = ofp.alternate ?? [];
  return {
    id: `simbrief-${clean(ofp.params?.request_id) ?? String(now)}`,
    source: 'simbrief',
    importedAt: now,
    callsign: flightNumber ? `${airline ?? ''}${flightNumber}` : null,
    origin,
    destination,
    alternate: alternate ? airport(alternate) : null,
    cruiseAltitudeFt: ofp.general?.initial_altitude ?? null,
    route: clean(ofp.general?.route) ?? '',
    approach: null, // the OFP does not name the approach
    waypoints,
    markers: fixes.filter(isMarker).map((fix) => ({
      kind: fix.ident === 'TOC' ? ('toc' as const) : ('tod' as const),
      position: { lat: fix.pos_lat, lon: fix.pos_long },
    })),
    plannedLoad: plannedLoadOf(ofp),
    ofp: ofpOf(ofp),
  };
}

export interface SimBriefClientOptions {
  readonly baseUrl?: string;
  readonly now: () => number;
  /** Injectable for tests; Node's fetch by default. */
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

export class SimBriefClient implements SimBriefSource {
  constructor(private readonly options: SimBriefClientOptions) {}

  async fetchLatest(pilot: SimBriefPilot): Promise<Result<FlightPlanInput, FlightPlanImportError>> {
    const url = new URL(this.options.baseUrl ?? DEFAULT_SIMBRIEF_URL);
    if ('username' in pilot) url.searchParams.set('username', pilot.username);
    else url.searchParams.set('userid', pilot.userId);
    url.searchParams.set('json', 'v2');

    let response: Response;
    try {
      response = await (this.options.fetch ?? fetch)(url, {
        headers: { accept: 'application/json', 'user-agent': 'remote-cockpit' },
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 30_000),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'request failed';
      return err({ kind: 'unavailable', reason: `SimBrief unreachable: ${reason}` });
    }
    const body: unknown = await response.json().catch(() => null);
    const status = z.object({ fetch: z.object({ status: z.string() }) }).safeParse(body);
    if (status.success && /unknown user/i.test(status.data.fetch.status))
      return err({ kind: 'unknownPilot' });
    if (response.status >= 500 || response.status === 429)
      return err({ kind: 'unavailable', reason: `SimBrief HTTP ${String(response.status)}` });
    if (status.success && status.data.fetch.status !== 'Success')
      return err({ kind: 'invalidData', reason: `SimBrief: ${status.data.fetch.status}` });
    const ofp = ofpSchema.safeParse(body);
    if (!ofp.success) return err({ kind: 'invalidData', reason: describeIssue(ofp.error) });
    return ok(mapOfp(ofp.data, this.options.now()));
  }
}
