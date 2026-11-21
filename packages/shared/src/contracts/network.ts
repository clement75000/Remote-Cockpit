import { z } from 'zod';
import { trafficDtoSchema } from './aircraft';

/**
 * Online network contract (`/api/v1/network/*`, WS channel `network`), Phase 9 (ADR-0016).
 * Mirrors the network types of `@remote-cockpit/domain`. Member names and the CIDs of other
 * members are never sent.
 */
const point = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });

export const controllerFacilitySchema = z.enum(['DEL', 'GND', 'TWR', 'APP', 'DEP', 'CTR', 'FSS']);
export type ControllerFacilityDto = z.infer<typeof controllerFacilitySchema>;

/** `network` WS channel and `GET /api/v1/network`: the feed's availability. */
export const networkStatusDtoSchema = z.object({
  /** `disabled`: no network configured on the server; `idle`: nothing fetched yet. */
  state: z.enum(['disabled', 'idle', 'ok', 'stale', 'unavailable']),
  updatedAt: z.number().nullable(),
  fetchedAt: z.number().nullable(),
  pilots: z.number().int().nonnegative(),
  controllers: z.number().int().nonnegative(),
  error: z.string().nullable(),
  airspace: z.enum(['loading', 'ready', 'unavailable']),
});
export type NetworkStatusDto = z.infer<typeof networkStatusDtoSchema>;

export const networkControllerDtoSchema = z.object({
  callsign: z.string(),
  facility: controllerFacilitySchema,
  frequency: z.string(),
  rating: z.string().nullable(),
  info: z.array(z.string()),
  logonAt: z.number(),
});
export type NetworkControllerDto = z.infer<typeof networkControllerDtoSchema>;

export const networkAtisDtoSchema = z.object({
  callsign: z.string(),
  frequency: z.string(),
  kind: z.enum(['departure', 'arrival', 'combined']),
  code: z.string().nullable(),
  lines: z.array(z.string()),
  logonAt: z.number(),
});
export type NetworkAtisDto = z.infer<typeof networkAtisDtoSchema>;

export const airportStationsDtoSchema = z.object({
  icao: z.string(),
  name: z.string().nullable(),
  position: point.nullable(),
  distanceNm: z.number().nullable(),
  controllers: z.array(networkControllerDtoSchema),
  atis: z.array(networkAtisDtoSchema),
});
export type AirportStationsDto = z.infer<typeof airportStationsDtoSchema>;

export const enrouteStationDtoSchema = z.object({
  controller: networkControllerDtoSchema,
  sectorName: z.string().nullable(),
  label: point.nullable(),
  /** The position asked about is inside this sector. */
  overhead: z.boolean(),
  distanceNm: z.number().nullable(),
});
export type EnrouteStationDto = z.infer<typeof enrouteStationDtoSchema>;

/** `GET /api/v1/network/controllers?near=lat,lon`. */
export const networkStationsDtoSchema = z.object({
  updatedAt: z.number(),
  airports: z.array(airportStationsDtoSchema),
  enroute: z.array(enrouteStationDtoSchema),
});
export type NetworkStationsDto = z.infer<typeof networkStationsDtoSchema>;

/** `[lon, lat]`, as GeoJSON. */
const lonLat = z.tuple([z.number(), z.number()]);

/** `GET /api/v1/network/coverage`. */
export const networkCoverageDtoSchema = z.object({
  updatedAt: z.number(),
  areas: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['sector', 'approach']),
      callsigns: z.array(z.string()),
      facility: controllerFacilitySchema,
      name: z.string().nullable(),
      label: point.nullable(),
      rings: z.array(z.array(lonLat)),
    }),
  ),
});
export type NetworkCoverageDto = z.infer<typeof networkCoverageDtoSchema>;

/** `GET /api/v1/network/traffic?near=lat,lon&radiusNm=`. */
export const networkTrafficDtoSchema = z.object({
  updatedAt: z.number(),
  targets: trafficDtoSchema,
});
export type NetworkTrafficDto = z.infer<typeof networkTrafficDtoSchema>;

export const networkFlightPlanDtoSchema = z.object({
  flightRules: z.enum(['IFR', 'VFR']),
  aircraftType: z.string().nullable(),
  departure: z.string().nullable(),
  arrival: z.string().nullable(),
  alternate: z.string().nullable(),
  cruiseAltitude: z.string().nullable(),
  cruiseTasKt: z.number().nullable(),
  route: z.string(),
  remarks: z.string(),
  assignedSquawk: z.string().nullable(),
  departureTime: z.string().nullable(),
  enrouteTime: z.string().nullable(),
  fuelTime: z.string().nullable(),
  revision: z.number().int(),
});
export type NetworkFlightPlanDto = z.infer<typeof networkFlightPlanDtoSchema>;

/** `GET /api/v1/network/members/:cid`: what the network shows of the pilot's own CID. */
export const networkMemberDtoSchema = z.object({
  updatedAt: z.number(),
  cid: z.number().int().positive(),
  status: z.enum(['flying', 'controlling', 'prefiled', 'offline']),
  pilot: z
    .object({
      callsign: z.string(),
      server: z.string(),
      pilotRating: z.string().nullable(),
      position: point,
      altitudeFt: z.number(),
      groundSpeedKt: z.number(),
      headingTrue: z.number(),
      transponder: z.string(),
      qnhHpa: z.number().nullable(),
      logonAt: z.number(),
      flightPlan: networkFlightPlanDtoSchema.nullable(),
    })
    .nullable(),
  prefile: z.object({ callsign: z.string(), flightPlan: networkFlightPlanDtoSchema }).nullable(),
  controller: networkControllerDtoSchema.nullable(),
  profile: z
    .object({
      pilotRating: z.string().nullable(),
      atcRating: z.string().nullable(),
      region: z.string().nullable(),
      division: z.string().nullable(),
      registeredAt: z.number().nullable(),
      pilotHours: z.number().nullable(),
      atcHours: z.number().nullable(),
    })
    .nullable(),
});
export type NetworkMemberDto = z.infer<typeof networkMemberDtoSchema>;

/** A VATSIM CID as typed by the pilot. */
export const vatsimCidSchema = z.coerce.number().int().min(1).max(99_999_999);
