import {
  APPROACH_COVERAGE_NM,
  AirspaceIndex,
  circleRing,
  distanceToNm,
  groupStations,
  isInsideBoundary,
  networkTrafficTarget,
  pilotSession,
  type AirportStations,
  type ControllerFacility,
  type EnrouteStation,
  type GeoPoint,
  type NetworkMember,
  type NetworkSnapshot,
  type PilotSession,
  type Timestamp,
  type TrafficTarget,
} from '@remote-cockpit/domain';
import type { EventBus } from '../events/event-bus';
import type { Clock } from '../ports/clock';
import type {
  AirspaceReferenceSource,
  NetworkFeedSource,
  NetworkMemberSource,
  NetworkSourceError,
} from '../ports/online-network';
import type { Cancel, Scheduler } from '../ports/scheduler';

/** The feed is regenerated every 15 s; VATSIM asks clients not to poll faster (R12). */
export const NETWORK_POLL_INTERVAL_MS = 15_000;
/** Polling stops when no client has asked for network data for this long. */
export const NETWORK_IDLE_AFTER_MS = 5 * 60_000;
/** A picture older than this is shown as stale. */
export const NETWORK_STALE_AFTER_MS = 2 * 60_000;
const MEMBER_TTL_MS = 60 * 60_000;
const AIRSPACE_RETRY_MS = 10 * 60_000;

export type NetworkFeedState = 'idle' | 'ok' | 'stale' | 'unavailable';

export interface NetworkStatus {
  /** `idle`: nothing fetched yet (no client has asked); `unavailable`: no picture at all. */
  readonly state: NetworkFeedState;
  readonly updatedAt: Timestamp | null;
  readonly fetchedAt: Timestamp | null;
  readonly pilots: number;
  readonly controllers: number;
  /** Why the last fetch failed, in words for the pilot; `null` after a success. */
  readonly error: string | null;
  /** Reference data that places stations on the map. */
  readonly airspace: 'loading' | 'ready' | 'unavailable';
}

export interface AirportStationsView extends AirportStations {
  readonly distanceNm: number | null;
}

export interface EnrouteStationView extends EnrouteStation {
  /** The position is inside this station's sector. */
  readonly overhead: boolean;
  readonly distanceNm: number | null;
}

export interface StationsView {
  readonly updatedAt: Timestamp;
  readonly airports: readonly AirportStationsView[];
  readonly enroute: readonly EnrouteStationView[];
}

/** One drawn coverage area: a sector outline, or an approach circle. */
export interface CoverageArea {
  readonly id: string;
  readonly kind: 'sector' | 'approach';
  readonly callsigns: readonly string[];
  readonly facility: ControllerFacility;
  readonly name: string | null;
  readonly label: GeoPoint | null;
  readonly rings: readonly (readonly GeoPoint[])[];
}

export interface MemberView {
  readonly updatedAt: Timestamp;
  readonly session: PilotSession;
  /** `null` when the profile could not be read; the session is still current. */
  readonly member: NetworkMember | null;
}

export interface OnlineNetworkServiceOptions {
  readonly feed: NetworkFeedSource;
  readonly airspace: AirspaceReferenceSource | null;
  readonly members: NetworkMemberSource | null;
  readonly eventBus: EventBus;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly pollIntervalMs?: number;
  readonly idleAfterMs?: number;
  readonly onError?: (error: NetworkSourceError, what: 'feed' | 'airspace' | 'member') => void;
}

const describe = (error: NetworkSourceError): string =>
  error.kind === 'notFound' ? 'not found' : error.reason;

/**
 * Online network picture (FR-NET-02..05). One poller for every client, server-side (R12): the feed
 * is fetched every 15 s while someone uses network data, and not at all otherwise. A request finds
 * the latest picture, fetching first when it is older than one poll. Read-only by design: nothing
 * is ever sent to the network (FR-NET-07).
 */
export class OnlineNetworkService {
  private snapshot: NetworkSnapshot | null = null;
  private fetchedAt: Timestamp | null = null;
  private lastError: string | null = null;
  private lastDemandAt = Number.NEGATIVE_INFINITY;
  private refreshing: Promise<void> | null = null;
  private airspaceIndex: AirspaceIndex | null = null;
  private airspaceLoad: Promise<AirspaceIndex | null> | null = null;
  private airspaceFailedAt: number | null = null;
  private readonly memberCache = new Map<number, { member: NetworkMember | null; at: number }>();
  private cancelPoll: Cancel | null = null;
  private publishedState: string | null = null;
  private readonly pollIntervalMs: number;
  private readonly idleAfterMs: number;

  constructor(private readonly options: OnlineNetworkServiceOptions) {
    this.pollIntervalMs = options.pollIntervalMs ?? NETWORK_POLL_INTERVAL_MS;
    this.idleAfterMs = options.idleAfterMs ?? NETWORK_IDLE_AFTER_MS;
  }

  /** Starts the demand-driven poller (from `main.ts`, so tests stay in control). */
  start(): void {
    this.cancelPoll ??= this.options.scheduler.setInterval(() => {
      if (this.options.clock.now() - this.lastDemandAt <= this.idleAfterMs) void this.refresh();
    }, this.pollIntervalMs);
  }

  dispose(): void {
    this.cancelPoll?.();
    this.cancelPoll = null;
  }

  status(): NetworkStatus {
    const now = this.options.clock.now();
    const state: NetworkFeedState = !this.snapshot
      ? this.lastError === null
        ? 'idle'
        : 'unavailable'
      : this.lastError !== null || now - this.snapshot.updatedAt > NETWORK_STALE_AFTER_MS
        ? 'stale'
        : 'ok';
    return {
      state,
      updatedAt: this.snapshot?.updatedAt ?? null,
      fetchedAt: this.fetchedAt,
      pilots: this.snapshot?.pilots.length ?? 0,
      controllers: this.snapshot?.controllers.length ?? 0,
      error: this.lastError,
      airspace: !this.options.airspace
        ? 'unavailable'
        : this.airspaceIndex
          ? 'ready'
          : this.airspaceFailedAt === null
            ? 'loading'
            : 'unavailable',
    };
  }

  /** The latest picture, fetched first when older than one poll; `null` when none is available. */
  async current(): Promise<NetworkSnapshot | null> {
    this.lastDemandAt = this.options.clock.now();
    const fetchedAt = this.fetchedAt;
    if (fetchedAt === null || this.options.clock.now() - fetchedAt >= this.pollIntervalMs)
      await this.refresh();
    return this.snapshot;
  }

  /** Online ATC by airport (nearest first when `near` is given) and airspace stations. */
  async stations(near: GeoPoint | null): Promise<StationsView | null> {
    const snapshot = await this.current();
    if (!snapshot) return null;
    const index = await this.index();
    const picture = groupStations(snapshot, index);
    const airports = picture.airports.map((group) => ({
      ...group,
      distanceNm: near ? distanceToNm(near, group.position) : null,
    }));
    const enroute = picture.enroute.map((station) => {
      const boundaries =
        index && station.sector ? index.boundaries(station.sector.boundaryIds) : [];
      return {
        ...station,
        overhead: near !== null && boundaries.some((boundary) => isInsideBoundary(near, boundary)),
        distanceNm: near ? distanceToNm(near, station.sector?.label ?? null) : null,
      };
    });
    if (near) {
      const byDistance = (a: number | null, b: number | null) =>
        (a ?? Number.POSITIVE_INFINITY) - (b ?? Number.POSITIVE_INFINITY);
      airports.sort((a, b) => byDistance(a.distanceNm, b.distanceNm));
      enroute.sort(
        (a, b) => Number(b.overhead) - Number(a.overhead) || byDistance(a.distanceNm, b.distanceNm),
      );
    }
    return { updatedAt: snapshot.updatedAt, airports, enroute };
  }

  /** Coverage of the online stations: sector outlines, approach circles (FR-NET-04). */
  async coverage(): Promise<{
    readonly updatedAt: Timestamp;
    readonly areas: CoverageArea[];
  } | null> {
    const snapshot = await this.current();
    if (!snapshot) return null;
    const index = await this.index();
    if (!index) return { updatedAt: snapshot.updatedAt, areas: [] };
    const picture = groupStations(snapshot, index);
    const sectors = new Map<string, CoverageArea>();
    for (const { controller, sector } of picture.enroute) {
      if (!sector || sector.boundaryIds.length === 0) continue;
      const id = sector.boundaryIds.join('+');
      const known = sectors.get(id);
      sectors.set(id, {
        id,
        kind: 'sector',
        callsigns: [...(known?.callsigns ?? []), controller.callsign],
        facility: controller.facility,
        name: sector.name,
        label: sector.label,
        rings: known?.rings ?? index.boundaries(sector.boundaryIds).flatMap((b) => b.rings),
      });
    }
    const approaches: CoverageArea[] = picture.airports.flatMap((airport) => {
      const radar = airport.controllers.filter((c) => c.facility === 'APP' || c.facility === 'DEP');
      const first = radar[0];
      if (!airport.position || !first) return [];
      return [
        {
          id: `${airport.icao}-approach`,
          kind: 'approach' as const,
          callsigns: radar.map((c) => c.callsign),
          facility: first.facility,
          name: airport.name,
          label: airport.position,
          rings: [circleRing(airport.position, APPROACH_COVERAGE_NM)],
        },
      ];
    });
    return { updatedAt: snapshot.updatedAt, areas: [...sectors.values(), ...approaches] };
  }

  /** Network pilots within `radiusNm` of a position, as map traffic (FR-NET-05). */
  async traffic(near: GeoPoint, radiusNm: number): Promise<TrafficTarget[] | null> {
    const snapshot = await this.current();
    if (!snapshot) return null;
    return snapshot.pilots
      .filter((pilot) => (distanceToNm(near, pilot.position) ?? Infinity) <= radiusNm)
      .map(networkTrafficTarget);
  }

  /** What the network shows of one member: flying, controlling, prefiled or offline. */
  async member(cid: number): Promise<MemberView | null> {
    const snapshot = await this.current();
    if (!snapshot) return null;
    return {
      updatedAt: snapshot.updatedAt,
      session: pilotSession(snapshot, cid),
      member: await this.memberProfile(cid),
    };
  }

  private async memberProfile(cid: number): Promise<NetworkMember | null> {
    const source = this.options.members;
    if (!source) return null;
    const now = this.options.clock.now();
    const cached = this.memberCache.get(cid);
    if (cached && now - cached.at < MEMBER_TTL_MS) return cached.member;
    const result = await source.fetchMember(cid);
    if (!result.ok) {
      this.options.onError?.(result.error, 'member');
      // A missing profile is cached; a transient failure is retried on the next request.
      if (result.error.kind === 'notFound') this.memberCache.set(cid, { member: null, at: now });
      return cached?.member ?? null;
    }
    this.memberCache.set(cid, { member: result.value, at: now });
    return result.value;
  }

  private refresh(): Promise<void> {
    this.refreshing ??= this.fetch().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async fetch(): Promise<void> {
    const result = await this.options.feed.fetchSnapshot();
    if (result.ok) {
      this.snapshot = result.value;
      this.fetchedAt = this.options.clock.now();
      this.lastError = null;
    } else {
      this.lastError = describe(result.error);
      this.options.onError?.(result.error, 'feed');
    }
    // Load the reference data alongside the first picture, so locations are ready early.
    void this.index();
    this.publishIfChanged();
  }

  private publishIfChanged(): void {
    const status = this.status();
    const key = `${status.state}|${String(status.updatedAt)}|${status.airspace}`;
    if (key === this.publishedState) return;
    this.publishedState = key;
    this.options.eventBus.publish({ type: 'network.snapshotUpdated', updatedAt: status.updatedAt });
  }

  private index(): Promise<AirspaceIndex | null> {
    const source = this.options.airspace;
    if (!source || this.airspaceIndex) return Promise.resolve(this.airspaceIndex);
    const failedAt = this.airspaceFailedAt;
    if (failedAt !== null && this.options.clock.now() - failedAt < AIRSPACE_RETRY_MS)
      return Promise.resolve(null);
    this.airspaceLoad ??= source
      .load()
      .then((result) => {
        if (result.ok) {
          this.airspaceIndex = new AirspaceIndex(result.value);
          this.airspaceFailedAt = null;
        } else {
          this.airspaceFailedAt = this.options.clock.now();
          this.options.onError?.(result.error, 'airspace');
        }
        this.publishIfChanged();
        return this.airspaceIndex;
      })
      .finally(() => {
        this.airspaceLoad = null;
      });
    return this.airspaceLoad;
  }
}
