import { z } from 'zod';
import type { NetworkFeedSource, NetworkSourceError } from '@remote-cockpit/application';
import {
  controllerFacility,
  isCallableFrequency,
  timestamp,
  type NetworkAtis,
  type NetworkController,
  type NetworkFlightPlan,
  type NetworkPilot,
  type NetworkPrefile,
  type NetworkSnapshot,
  wrapDegrees,
} from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import { getJson, type VatsimHttpOptions } from './http';

/**
 * VATSIM data feed v3 adapter (anti-corruption layer): https://data.vatsim.net/v3/vatsim-data.json
 * → `NetworkSnapshot`. Only the fields used are validated, and each entry on its own: one odd
 * entry is dropped rather than losing the whole picture. Observers and positions without a
 * primary frequency are left out. Member names are never read.
 */
export const DEFAULT_VATSIM_DATA_URL = 'https://data.vatsim.net/v3/vatsim-data.json';

const text = z
  .string()
  .nullish()
  .transform((value) => value?.trim() ?? '');
const flightPlanSchema = z.object({
  flight_rules: text,
  aircraft_short: text,
  departure: text,
  arrival: text,
  alternate: text,
  cruise_tas: text,
  altitude: text,
  deptime: text,
  enroute_time: text,
  fuel_time: text,
  remarks: text,
  route: text,
  revision_id: z.number().int().catch(0),
  assigned_transponder: text,
});

const pilotSchema = z.object({
  cid: z.number().int(),
  callsign: z.string().min(1),
  server: text,
  pilot_rating: z.number().int().catch(-1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  altitude: z.number(),
  groundspeed: z.number(),
  heading: z.number(),
  transponder: text,
  qnh_mb: z.number().nullish(),
  flight_plan: flightPlanSchema.nullish(),
  logon_time: z.string(),
});

const controllerSchema = z.object({
  cid: z.number().int(),
  callsign: z.string().min(1),
  frequency: z.string(),
  facility: z.number().int(),
  rating: z.number().int().catch(-1),
  text_atis: z.array(z.string()).nullish(),
  logon_time: z.string(),
});

const atisSchema = controllerSchema.extend({ atis_code: z.string().nullish() });

const prefileSchema = z.object({
  cid: z.number().int(),
  callsign: z.string().min(1),
  flight_plan: flightPlanSchema,
});

const feedSchema = z.object({
  general: z.object({ update_timestamp: z.string() }),
  pilots: z.array(z.unknown()),
  controllers: z.array(z.unknown()),
  atis: z.array(z.unknown()),
  prefiles: z.array(z.unknown()).default([]),
  ratings: z.array(z.object({ id: z.number(), short: z.string() })).default([]),
  pilot_ratings: z.array(z.object({ id: z.number(), short_name: z.string() })).default([]),
});

const orNull = (value: string): string | null => (value === '' ? null : value);
const time = (iso: string) => timestamp(Number.isFinite(Date.parse(iso)) ? Date.parse(iso) : 0);

function flightPlan(raw: z.infer<typeof flightPlanSchema>): NetworkFlightPlan {
  const squawk = raw.assigned_transponder;
  const tas = Number(raw.cruise_tas);
  return {
    flightRules: raw.flight_rules.toUpperCase().startsWith('V') ? 'VFR' : 'IFR',
    aircraftType: orNull(raw.aircraft_short.toUpperCase()),
    departure: orNull(raw.departure.toUpperCase()),
    arrival: orNull(raw.arrival.toUpperCase()),
    alternate: orNull(raw.alternate.toUpperCase()),
    cruiseAltitude: orNull(raw.altitude.toUpperCase()),
    cruiseTasKt: raw.cruise_tas !== '' && Number.isFinite(tas) && tas > 0 ? tas : null,
    route: raw.route,
    remarks: raw.remarks,
    // `0000` is the feed's "none assigned".
    assignedSquawk: /^[0-7]{4}$/.test(squawk) && squawk !== '0000' ? squawk : null,
    departureTime: orNull(raw.deptime),
    enrouteTime: orNull(raw.enroute_time),
    fuelTime: orNull(raw.fuel_time),
    revision: raw.revision_id,
  };
}

/** Parses each entry on its own, dropping the ones that do not match. */
function each<S extends z.ZodType, T>(
  items: readonly unknown[],
  schema: S,
  map: (item: z.infer<S>) => T | null,
): T[] {
  return items.flatMap((item) => {
    const parsed = schema.safeParse(item);
    if (!parsed.success) return [];
    const mapped = map(parsed.data);
    return mapped === null ? [] : [mapped];
  });
}

/** The ACL proper: a parsed feed document → domain snapshot. */
export function toNetworkSnapshot(document: unknown): Result<NetworkSnapshot, NetworkSourceError> {
  const parsed = feedSchema.safeParse(document);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return err({
      kind: 'invalidData',
      reason: `unexpected VATSIM feed format at ${issue?.path.map(String).join('.') ?? '(root)'}`,
    });
  }
  const feed = parsed.data;
  const updated = Date.parse(feed.general.update_timestamp);
  if (!Number.isFinite(updated))
    return err({ kind: 'invalidData', reason: 'VATSIM feed without a valid update time' });
  const atcRating = new Map(feed.ratings.map((r) => [r.id, r.short]));
  const pilotRating = new Map(feed.pilot_ratings.map((r) => [r.id, r.short_name]));

  const pilots = each(feed.pilots, pilotSchema, (p): NetworkPilot => ({
    cid: p.cid,
    callsign: p.callsign.toUpperCase(),
    server: p.server,
    pilotRating: pilotRating.get(p.pilot_rating) ?? null,
    position: { lat: p.latitude, lon: p.longitude },
    altitudeFt: p.altitude,
    groundSpeedKt: p.groundspeed,
    headingTrue: wrapDegrees(p.heading),
    transponder: p.transponder.padStart(4, '0'),
    qnhHpa: p.qnh_mb ?? null,
    flightPlan: p.flight_plan ? flightPlan(p.flight_plan) : null,
    logonAt: time(p.logon_time),
  }));
  const controllers = each(feed.controllers, controllerSchema, (c): NetworkController | null => {
    const facility = controllerFacility(c.callsign, c.facility);
    if (!facility || !isCallableFrequency(c.frequency)) return null;
    return {
      cid: c.cid,
      callsign: c.callsign.toUpperCase(),
      facility,
      frequency: c.frequency,
      rating: atcRating.get(c.rating) ?? null,
      info: c.text_atis ?? [],
      logonAt: time(c.logon_time),
    };
  });
  const atis = each(feed.atis, atisSchema, (a): NetworkAtis => ({
    cid: a.cid,
    callsign: a.callsign.toUpperCase(),
    frequency: a.frequency,
    code: orNull(a.atis_code?.trim().toUpperCase() ?? ''),
    lines: a.text_atis ?? [],
    logonAt: time(a.logon_time),
  }));
  const prefiles = each(feed.prefiles, prefileSchema, (p): NetworkPrefile => ({
    cid: p.cid,
    callsign: p.callsign.toUpperCase(),
    flightPlan: flightPlan(p.flight_plan),
  }));
  return ok({ updatedAt: timestamp(updated), pilots, controllers, atis, prefiles });
}

export interface VatsimFeedClientOptions extends VatsimHttpOptions {
  readonly url?: string;
}

export class VatsimFeedClient implements NetworkFeedSource {
  constructor(private readonly options: VatsimFeedClientOptions = {}) {}

  async fetchSnapshot(): Promise<Result<NetworkSnapshot, NetworkSourceError>> {
    const document = await getJson(this.options.url ?? DEFAULT_VATSIM_DATA_URL, this.options);
    return document.ok ? toNetworkSnapshot(document.value) : document;
  }
}
