import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import type {
  CoverageArea,
  EnrouteStationView,
  MemberView,
  NetworkStatus,
  OnlineNetworkService,
  PairingService,
  StationsView,
} from '@remote-cockpit/application';
import {
  atisKind,
  geoPoint,
  type GeoPoint,
  type NetworkAtis,
  type NetworkController,
  type NetworkFlightPlan,
} from '@remote-cockpit/domain';
import {
  vatsimCidSchema,
  type NetworkAtisDto,
  type NetworkControllerDto,
  type NetworkCoverageDto,
  type NetworkFlightPlanDto,
  type NetworkMemberDto,
  type NetworkStationsDto,
  type NetworkStatusDto,
} from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface NetworkRoutesOptions {
  /** `null` with `RC_NETWORK=none`. */
  readonly network: OnlineNetworkService | null;
  readonly pairing: PairingService;
}

/** Largest traffic radius a client may ask for (the map shows up to ~160 NM across). */
const MAX_TRAFFIC_RADIUS_NM = 300;

const DISABLED_STATUS: NetworkStatusDto = {
  state: 'disabled',
  updatedAt: null,
  fetchedAt: null,
  pilots: 0,
  controllers: 0,
  error: null,
  airspace: 'unavailable',
};

export const toNetworkStatusDto = (status: NetworkStatus | null): NetworkStatusDto =>
  status ? { ...status } : DISABLED_STATUS;

const toControllerDto = (c: NetworkController): NetworkControllerDto => ({
  callsign: c.callsign,
  facility: c.facility,
  frequency: c.frequency,
  rating: c.rating,
  info: [...c.info],
  logonAt: c.logonAt,
});

const toAtisDto = (a: NetworkAtis): NetworkAtisDto => ({
  callsign: a.callsign,
  frequency: a.frequency,
  kind: atisKind(a.callsign),
  code: a.code,
  lines: [...a.lines],
  logonAt: a.logonAt,
});

const toEnrouteDto = (e: EnrouteStationView) => ({
  controller: toControllerDto(e.controller),
  sectorName: e.sector?.name ?? null,
  label: e.sector?.label ?? null,
  overhead: e.overhead,
  distanceNm: e.distanceNm,
});

export const toStationsDto = (view: StationsView): NetworkStationsDto => ({
  updatedAt: view.updatedAt,
  airports: view.airports.map((a) => ({
    icao: a.icao,
    name: a.name,
    position: a.position,
    distanceNm: a.distanceNm,
    controllers: a.controllers.map(toControllerDto),
    atis: a.atis.map(toAtisDto),
  })),
  enroute: view.enroute.map(toEnrouteDto),
});

const lonLat = (p: GeoPoint): [number, number] => [p.lon, p.lat];

export const toCoverageDto = (
  updatedAt: number,
  areas: readonly CoverageArea[],
): NetworkCoverageDto => ({
  updatedAt,
  areas: areas.map((area) => ({
    id: area.id,
    kind: area.kind,
    callsigns: [...area.callsigns],
    facility: area.facility,
    name: area.name,
    label: area.label,
    rings: area.rings.map((ring) => ring.map(lonLat)),
  })),
});

const toFlightPlanDto = (plan: NetworkFlightPlan): NetworkFlightPlanDto => ({ ...plan });

export const toMemberDto = (view: MemberView): NetworkMemberDto => {
  const { session, member } = view;
  const pilot = session.pilot;
  return {
    updatedAt: view.updatedAt,
    cid: session.cid,
    status: session.status,
    pilot: pilot
      ? {
          callsign: pilot.callsign,
          server: pilot.server,
          pilotRating: pilot.pilotRating,
          position: pilot.position,
          altitudeFt: pilot.altitudeFt,
          groundSpeedKt: pilot.groundSpeedKt,
          headingTrue: pilot.headingTrue,
          transponder: pilot.transponder,
          qnhHpa: pilot.qnhHpa,
          logonAt: pilot.logonAt,
          flightPlan: pilot.flightPlan ? toFlightPlanDto(pilot.flightPlan) : null,
        }
      : null,
    prefile: session.prefile
      ? {
          callsign: session.prefile.callsign,
          flightPlan: toFlightPlanDto(session.prefile.flightPlan),
        }
      : null,
    controller: session.controller ? toControllerDto(session.controller) : null,
    profile: member
      ? {
          pilotRating: member.pilotRating,
          atcRating: member.atcRating,
          region: member.region,
          division: member.division,
          registeredAt: member.registeredAt,
          pilotHours: member.pilotHours,
          atcHours: member.atcHours,
        }
      : null,
  };
};

/** `near=lat,lon`; `undefined` when absent, `null` when malformed. */
function parseNear(value: unknown): GeoPoint | null | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') return null;
  const [lat, lon, extra] = value.split(',').map((part) => Number(part.trim()));
  if (lat === undefined || lon === undefined || extra !== undefined) return null;
  const point = geoPoint(lat, lon);
  return point.ok ? point.value : null;
}

const nearQuery = z.object({ near: z.string().optional() });
const trafficQuery = z.object({
  near: z.string(),
  radiusNm: z.coerce.number().positive().max(MAX_TRAFFIC_RADIUS_NM).default(80),
});

const memberParams = z.object({ cid: vatsimCidSchema });

const invalidPosition = (reply: FastifyReply) =>
  sendProblem(
    reply,
    400,
    'INVALID_POSITION',
    'Invalid position',
    'near must be "lat,lon" in WGS84 degrees.',
  );

const unavailable = (reply: FastifyReply, status: NetworkStatus) =>
  sendProblem(
    reply,
    503,
    'NETWORK_UNAVAILABLE',
    'Network data unavailable',
    status.error ?? 'The VATSIM data feed could not be read.',
  );

/** Online network (FR-NET-02..05, docs/architecture/11-api-design.md). Requires pairing. */
export const networkRoutes: FastifyPluginAsync<NetworkRoutesOptions> = (server, options) => {
  server.addHook('onRequest', requireDevice(options.pairing));

  server.get('/network', () => toNetworkStatusDto(options.network?.status() ?? null));

  const service = options.network;
  const disabled = (reply: FastifyReply) =>
    sendProblem(
      reply,
      503,
      'NETWORK_DISABLED',
      'Online network disabled',
      'The server runs with RC_NETWORK=none.',
    );

  server.get('/network/controllers', async (request, reply) => {
    if (!service) return disabled(reply);
    const query = nearQuery.safeParse(request.query);
    const near = query.success ? parseNear(query.data.near) : null;
    if (near === null) return invalidPosition(reply);
    const view = await service.stations(near ?? null);
    return view ? toStationsDto(view) : unavailable(reply, service.status());
  });

  server.get('/network/coverage', async (_request, reply) => {
    if (!service) return disabled(reply);
    const coverage = await service.coverage();
    return coverage
      ? toCoverageDto(coverage.updatedAt, coverage.areas)
      : unavailable(reply, service.status());
  });

  server.get('/network/traffic', async (request, reply) => {
    if (!service) return disabled(reply);
    const query = trafficQuery.safeParse(request.query);
    const near = query.success ? parseNear(query.data.near) : null;
    if (!query.success || !near) return invalidPosition(reply);
    const targets = await service.traffic(near, query.data.radiusNm);
    const updatedAt = service.status().updatedAt;
    return targets && updatedAt !== null
      ? { updatedAt, targets }
      : unavailable(reply, service.status());
  });

  server.get('/network/members/:cid', async (request, reply) => {
    if (!service) return disabled(reply);
    const params = memberParams.safeParse(request.params);
    if (!params.success)
      return sendProblem(
        reply,
        400,
        'INVALID_CID',
        'Invalid VATSIM CID',
        'A VATSIM CID is a number of up to 8 digits.',
      );
    const view = await service.member(params.data.cid);
    return view ? toMemberDto(view) : unavailable(reply, service.status());
  });

  return Promise.resolve();
};
