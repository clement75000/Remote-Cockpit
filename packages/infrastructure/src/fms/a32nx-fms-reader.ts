import { z } from 'zod';
import type { FmsFlightPlanReader, FmsReadResult } from '@remote-cockpit/application';
import type {
  Constraint,
  FlightPlanAirport,
  FlightPlanInput,
  FlightPlanWaypointInput,
  GeoPoint,
  LegSegment,
} from '@remote-cockpit/domain';
import { A32NX_FMS_PROBE_SCRIPT, A32NX_FMS_SCRIPT } from './a32nx-fms-script';
import { CoherentDebugger, DEVELOPER_MODE_HINT, type DebuggerPage } from './coherent-debugger';

/**
 * Live flight plan of the FlyByWire A32NX (ADR-0012): evaluates the read-only extraction script
 * in the MCDU avionics page and maps its output (anti-corruption layer) to flight plan input.
 */
const point = z.tuple([z.number(), z.number()]).nullable();
const legSchema = z.union([
  z.object({ disc: z.literal(true) }),
  z.object({
    ident: z.string(),
    type: z.string().nullable(),
    segment: z.string().nullable(),
    annotation: z.string().nullable(),
    fix: point,
    end: point,
    altDesc: z.string().nullable(),
    alt1: z.number().nullable(),
    alt2: z.number().nullable(),
    speedDesc: z.string().nullable(),
    speed: z.number().nullable(),
    pilot: z.boolean(),
    overfly: z.boolean(),
  }),
]);
const airportSchema = z
  .object({ ident: z.string(), name: z.string().nullable(), at: point })
  .nullable();
const runwaySchema = z.object({ ident: z.string(), at: point }).nullable();

const snapshotSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('no-fms') }),
  z.object({ status: z.literal('no-plan') }),
  z.object({
    status: z.literal('ok'),
    version: z.number().optional(),
    activeLegIndex: z.number(),
    temporary: z.boolean(),
    flightNumber: z.string().nullable(),
    cruiseLevel: z.number().nullable(),
    origin: airportSchema,
    originRunway: runwaySchema,
    destination: airportSchema,
    destinationRunway: runwaySchema,
    alternate: airportSchema,
    departure: z.string().nullable(),
    arrival: z.string().nullable(),
    approachVia: z.string().nullable(),
    approach: z.string().nullable(),
    legs: z.array(legSchema),
    pseudo: z.array(
      z.object({ ident: z.string(), at: point, legIndex: z.number().nullable().optional() }),
    ),
  }),
]);
export type A32nxSnapshot = Extract<z.infer<typeof snapshotSchema>, { status: 'ok' }>;
type RawLeg = Extract<z.infer<typeof legSchema>, { ident: string }>;

const geo = (p: readonly [number, number] | null): GeoPoint | null =>
  p ? { lat: p[0], lon: p[1] } : null;

const SEGMENTS: Readonly<Record<string, LegSegment>> = {
  departureRunwayTransitionSegment: 'sid',
  departureSegment: 'sid',
  departureEnrouteTransitionSegment: 'sid',
  enrouteSegment: 'enroute',
  arrivalEnrouteTransitionSegment: 'star',
  arrivalSegment: 'star',
  arrivalRunwayTransitionSegment: 'star',
  approachViaSegment: 'approach',
  approachSegment: 'approach',
  destinationSegment: 'destination',
  missedApproachSegment: 'missedApproach',
};

/**
 * ARINC 424 altitude descriptors (5.29) → constraints. Glideslope and step-down variants keep
 * their primary altitude: `G`/`I`/`X` at, `H`/`J`/`V` at or above, `Y` at or below, `C` at or
 * above altitude 2.
 */
function altitudeConstraint(leg: RawLeg): Constraint | null {
  const { altDesc, alt1, alt2 } = leg;
  if (!altDesc || alt1 === null) return null;
  switch (altDesc) {
    case '@':
    case 'G':
    case 'I':
    case 'X':
      return { kind: 'altAt', altitudeFt: alt1 };
    case '+':
    case 'H':
    case 'J':
    case 'V':
      return { kind: 'altAtOrAbove', altitudeFt: alt1 };
    case '-':
    case 'Y':
      return { kind: 'altAtOrBelow', altitudeFt: alt1 };
    case 'B':
      return alt2 === null
        ? { kind: 'altAt', altitudeFt: alt1 }
        : { kind: 'altWindow', lowerFt: Math.min(alt1, alt2), upperFt: Math.max(alt1, alt2) };
    case 'C':
      return alt2 === null ? null : { kind: 'altAtOrAbove', altitudeFt: alt2 };
    default:
      return null;
  }
}

function speedConstraint(leg: RawLeg): Constraint | null {
  if (!leg.speed) return null;
  switch (leg.speedDesc ?? '') {
    case '-':
      return { kind: 'speedAtOrBelow', speedKt: leg.speed };
    case '+':
      return { kind: 'speedAtOrAbove', speedKt: leg.speed };
    default:
      return { kind: 'speedAt', speedKt: leg.speed };
  }
}

const stripAirport = (runway: string | undefined, airport: string | undefined): string | null => {
  if (!runway) return null;
  return airport && runway.startsWith(airport) ? runway.slice(airport.length) : runway;
};

function airport(
  raw: A32nxSnapshot['origin'],
  runway: A32nxSnapshot['originRunway'],
): FlightPlanAirport | null {
  const position = geo(raw?.at ?? null);
  if (!raw || !position) return null;
  return {
    icao: raw.ident,
    name: raw.name,
    position,
    runway: stripAirport(runway?.ident, raw.ident),
    runwayThreshold: geo(runway?.at ?? null),
    elevationFt: null,
  };
}

/** Route string in ICAO form from the en-route legs: airways once, with their exit fix. */
function routeString(
  sid: string | null,
  legs: readonly FlightPlanWaypointInput[],
  star: string | null,
): string {
  const tokens: string[] = sid ? [sid] : [];
  const enroute = legs.filter((leg) => leg.segment === 'enroute');
  enroute.forEach((leg, i) => {
    if (leg.via && tokens.at(-1) !== leg.via) tokens.push(leg.via);
    const next = enroute[i + 1];
    if (!leg.via || next?.via !== leg.via) tokens.push(leg.ident);
  });
  if (star) tokens.push(star);
  return tokens.join(' ');
}

export type MappedSnapshot =
  | {
      readonly status: 'connected';
      readonly input: FlightPlanInput;
      readonly activeLegIndex: number;
    }
  | { readonly status: 'empty'; readonly detail: string };

/** FBW snapshot → plan input, the FMS active leg translated to the input's leg index. */
export function mapA32nxSnapshot(snapshot: A32nxSnapshot, now: number): MappedSnapshot {
  const origin = airport(snapshot.origin, snapshot.originRunway);
  const destination = airport(snapshot.destination, snapshot.destinationRunway);
  if (!origin || !destination)
    return { status: 'empty', detail: 'The MCDU flight plan has no origin and destination yet.' };

  const waypoints: FlightPlanWaypointInput[] = [];
  /** FMS leg index → index in `waypoints` of the first leg at or after it. */
  const indexAfter: number[] = [];
  snapshot.legs.forEach((leg) => {
    indexAfter.push(waypoints.length);
    if ('disc' in leg) {
      // A discontinuity before the first leg has nothing to break: ignore it.
      const previous = waypoints.at(-1);
      if (previous) waypoints[waypoints.length - 1] = { ...previous, discontinuityAfter: true };
      return;
    }
    if (leg.segment === 'originSegment') return; // the departure runway: the plan's origin
    const position = geo(leg.fix) ?? geo(leg.end);
    if (!position) return; // a leg the FMS has not placed yet (no fix, no computed path)
    const constraints = [altitudeConstraint(leg), speedConstraint(leg)].filter(
      (c): c is Constraint => c !== null,
    );
    waypoints.push({
      ident: leg.ident,
      name: null,
      kind: 'fix',
      position,
      via: leg.annotation,
      segment: SEGMENTS[leg.segment ?? ''] ?? 'enroute',
      plannedAltitudeFt: null,
      constraints,
      legType: leg.type,
      discontinuityAfter: false,
      pilotEntered: leg.pilot,
    });
  });
  if (waypoints.length === 0)
    return { status: 'empty', detail: 'The MCDU flight plan has no legs yet.' };

  const approachLeg = [...waypoints].reverse().find((w) => w.segment === 'approach');
  const approachName = approachLeg?.via ?? snapshot.approach;
  const markers: { kind: 'toc' | 'tod'; position: GeoPoint }[] = [];
  for (const p of snapshot.pseudo) {
    const position = geo(p.at);
    if (!position) continue;
    if (p.ident.includes('T/C')) markers.push({ kind: 'toc', position });
    else if (p.ident.includes('T/D')) markers.push({ kind: 'tod', position });
  }
  const alternate = snapshot.alternate ? airport(snapshot.alternate, null) : null;

  return {
    status: 'connected',
    activeLegIndex: Math.min(
      waypoints.length - 1,
      indexAfter[snapshot.activeLegIndex] ?? waypoints.length - 1,
    ),
    input: {
      id: `fms-${origin.icao}-${destination.icao}`,
      source: 'fms',
      importedAt: now,
      callsign: snapshot.flightNumber,
      origin,
      destination,
      alternate,
      cruiseAltitudeFt: snapshot.cruiseLevel ? snapshot.cruiseLevel * 100 : null,
      route: routeString(snapshot.departure, waypoints, snapshot.arrival),
      approach: approachName
        ? snapshot.approachVia
          ? `${approachName} via ${snapshot.approachVia}`
          : approachName
        : null,
      sid: snapshot.departure,
      star: snapshot.arrival,
      waypoints,
      markers,
      pendingRevision: snapshot.temporary,
    },
  };
}

export interface A32nxFmsReaderOptions {
  readonly debuggerUrl: string;
  readonly now: () => number;
  /** The Coherent GT debugger; a real client on `debuggerUrl` without it (tests inject one). */
  readonly debuggerClient?: Pick<CoherentDebugger, 'listPages' | 'evaluate'>;
  /** A full read at least this often even when the probe sees no change (default 30 s). */
  readonly fullReadEveryMs?: number;
}

/** The A32NX FMS lives in the MCDU avionics page. */
const MCDU_PAGE = /A32NX_MCDU/i;
const FULL_READ_EVERY_MS = 30_000;

type McduAnswer = { ok: true; value: unknown } | { ok: false; result: FmsReadResult };

const EMPTY_DETAIL = {
  'no-fms': 'The A32NX FMS is not running yet: power the aircraft.',
  'no-plan': 'The MCDU has no active flight plan.',
} as const;

/**
 * Reads the plan through the MSFS avionics debugger with as little work inside the simulator as
 * possible: the MCDU page is looked up once (again only when it stops answering), and each poll
 * evaluates a tiny change probe; the full plan is serialised only when the probe's key changes.
 */
export class A32nxFmsReader implements FmsFlightPlanReader {
  private readonly debuggerClient: Pick<CoherentDebugger, 'listPages' | 'evaluate'>;
  private page: DebuggerPage | null = null;
  /** The last full read and the probe key it was taken under. */
  private last: {
    readonly key: string;
    readonly at: number;
    readonly result: FmsReadResult;
  } | null = null;

  constructor(private readonly options: A32nxFmsReaderOptions) {
    this.debuggerClient = options.debuggerClient ?? new CoherentDebugger(options.debuggerUrl);
  }

  async read(): Promise<FmsReadResult> {
    const probe = await this.onMcdu(A32NX_FMS_PROBE_SCRIPT);
    if (!probe.ok) {
      this.last = null;
      return probe.result;
    }
    const key = String(probe.value);
    if (key === 'no-fms' || key === 'no-plan') {
      this.last = null;
      return { status: 'empty', detail: EMPTY_DETAIL[key] };
    }
    const now = this.options.now();
    const last = this.last;
    if (
      key !== 'unversioned' &&
      last?.key === key &&
      now - last.at < (this.options.fullReadEveryMs ?? FULL_READ_EVERY_MS)
    )
      return last.result;
    const result = await this.readFull();
    this.last = result.status === 'connected' ? { key, at: now, result } : null;
    return result;
  }

  /** Evaluates a script in the MCDU page; a remembered page that stopped answering is looked up again. */
  private async onMcdu(script: string): Promise<McduAnswer> {
    const remembered = this.page;
    let page = remembered;
    if (!page) {
      let pages: DebuggerPage[];
      try {
        pages = await this.debuggerClient.listPages();
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'no answer';
        return {
          ok: false,
          result: {
            status: 'unreachable',
            detail: `Cannot reach the MSFS avionics debugger at ${this.options.debuggerUrl} (${reason}). ${DEVELOPER_MODE_HINT}`,
          },
        };
      }
      page = pages.find((p) => MCDU_PAGE.test(p.title)) ?? null;
      if (!page)
        return {
          ok: false,
          result: {
            status: 'noAircraft',
            detail: 'No FlyByWire A32NX MCDU is loaded. Load the A32NX and power its avionics.',
          },
        };
      this.page = page;
    }
    try {
      return { ok: true, value: await this.debuggerClient.evaluate(page, script) };
    } catch (error) {
      this.page = null;
      // The aircraft may have been reloaded under a new page: look it up once more.
      if (remembered) return this.onMcdu(script);
      const reason = error instanceof Error ? error.message : 'no answer';
      return {
        ok: false,
        result: { status: 'noAircraft', detail: `The A32NX MCDU did not answer (${reason}).` },
      };
    }
  }

  private async readFull(): Promise<FmsReadResult> {
    const answer = await this.onMcdu(A32NX_FMS_SCRIPT);
    if (!answer.ok) return answer.result;
    let raw: unknown;
    try {
      raw = JSON.parse(String(answer.value));
    } catch {
      raw = null;
    }
    const parsed = snapshotSchema.safeParse(raw);
    if (!parsed.success)
      return {
        status: 'noAircraft',
        detail:
          'Unexpected answer from the A32NX MCDU: this A32NX version may not be supported yet.',
      };
    const snapshot = parsed.data;
    if (snapshot.status !== 'ok') return { status: 'empty', detail: EMPTY_DETAIL[snapshot.status] };
    const mapped = mapA32nxSnapshot(snapshot, this.options.now());
    return mapped.status === 'connected'
      ? {
          status: 'connected',
          snapshot: { input: mapped.input, activeLegIndex: mapped.activeLegIndex },
        }
      : mapped;
  }
}
