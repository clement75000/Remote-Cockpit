import { destinationPoint, distanceBetween, type GeoPoint } from '../geo';
import { metersToNauticalMiles, nauticalMiles, nauticalMilesToMeters } from '../units';
import {
  CONTROLLER_FACILITIES,
  isAirportFacility,
  type ControllerFacility,
  type NetworkAtis,
  type NetworkController,
  type NetworkPilot,
  type NetworkPrefile,
  type NetworkSnapshot,
} from './network';
import type { TrafficTarget } from '../traffic';

/**
 * Where network stations are: the airports and airspace sectors their callsigns name. The
 * reference data (VATSpy in production) is loaded by an adapter; locating and grouping is pure.
 */

export interface NetworkAirport {
  readonly icao: string;
  readonly name: string;
  readonly position: GeoPoint;
  /** IATA code or FAA LID (`JFK`): US stations use it as their callsign prefix. */
  readonly iata: string | null;
  /** An alias entry (heliport, alternative code), used only when nothing else matches. */
  readonly pseudo: boolean;
}

/** An airspace sector (FIR or one of its sub-sectors) and the boundary it is drawn with. */
export interface NetworkSector {
  /** Sector code (`EGTT`, `EGTT-S`). */
  readonly id: string;
  readonly name: string;
  /** Callsign prefix of its controllers (`LON_S`); `null` when it is the sector code itself. */
  readonly callsignPrefix: string | null;
  readonly boundaryId: string;
}

/** Upper airspace made of several sectors (`EURM`). */
export interface NetworkUir {
  readonly id: string;
  readonly name: string;
  readonly sectorIds: readonly string[];
}

/** A sector outline: outer rings only, enough for display. */
export interface SectorBoundary {
  readonly id: string;
  readonly oceanic: boolean;
  readonly label: GeoPoint;
  readonly rings: readonly (readonly GeoPoint[])[];
}

export interface AirspaceReference {
  readonly airports: readonly NetworkAirport[];
  readonly sectors: readonly NetworkSector[];
  readonly uirs: readonly NetworkUir[];
  readonly boundaries: readonly SectorBoundary[];
}

/** An airspace station located on its sector(s). */
export interface SectorMatch {
  readonly name: string;
  readonly boundaryIds: readonly string[];
  readonly label: GeoPoint | null;
}

/** Callsign segments without empty ones: `EDDM_N__TWR` → `EDDM`, `N`, `TWR`. */
const segments = (callsign: string): string[] =>
  callsign.trim().toUpperCase().split('_').filter(Boolean);

/**
 * The ATC position a connection holds: its callsign suffix when it names one (`_DEP` is an
 * approach-facility connection serving departures), else the network's facility code. `null` for
 * observers, ATIS and unknown codes.
 */
export function controllerFacility(
  callsign: string,
  facilityCode: number,
): ControllerFacility | null {
  const suffix = segments(callsign).at(-1) ?? '';
  if (suffix === 'ATIS' || suffix === 'OBS') return null;
  const named = CONTROLLER_FACILITIES.find((facility) => facility === suffix);
  if (named) return named;
  switch (facilityCode) {
    case 1:
      return 'FSS';
    case 2:
      return 'DEL';
    case 3:
      return 'GND';
    case 4:
      return 'TWR';
    case 5:
      return 'APP';
    case 6:
      return 'CTR';
    default:
      return null;
  }
}

/** The COM band of the A320 radios: a station outside it cannot be called (`199.998`: none). */
export function isCallableFrequency(frequency: string): boolean {
  const mhz = Number(frequency);
  return Number.isFinite(mhz) && mhz >= 118 && mhz < 137;
}

/** Departure, arrival or combined ATIS, from the callsign (`EGLL_D_ATIS`). */
export function atisKind(callsign: string): 'departure' | 'arrival' | 'combined' {
  const parts = segments(callsign);
  if (parts.length < 3) return 'combined';
  const qualifier = parts[1];
  if (qualifier === 'D' || qualifier === 'DEP') return 'departure';
  if (qualifier === 'A' || qualifier === 'ARR') return 'arrival';
  return 'combined';
}

/** The information letter: the published one, else read from the text ("INFORMATION K"). */
export function atisCode(code: string | null, lines: readonly string[]): string | null {
  const published = code?.trim().toUpperCase();
  if (published && /^[A-Z]$/.test(published)) return published;
  const text = lines.join(' ').toUpperCase();
  const match = /\bINFO(?:RMATION)?\s+([A-Z])\b/.exec(text);
  return match?.[1] ?? null;
}

/** Fast lookups over the reference data; build once per reference load. */
export class AirspaceIndex {
  private readonly byIcao = new Map<string, NetworkAirport>();
  private readonly byIata = new Map<string, NetworkAirport>();
  private readonly sectorsByPrefix = new Map<string, NetworkSector>();
  private readonly sectorsById = new Map<string, NetworkSector>();
  private readonly uirs = new Map<string, NetworkUir>();
  private readonly boundaryMap = new Map<string, SectorBoundary[]>();

  constructor(reference: AirspaceReference) {
    for (const airport of reference.airports) {
      const icao = airport.icao.toUpperCase();
      const known = this.byIcao.get(icao);
      if (!known || (known.pseudo && !airport.pseudo)) this.byIcao.set(icao, airport);
      const iata = airport.iata?.toUpperCase();
      if (iata) {
        const knownIata = this.byIata.get(iata);
        if (!knownIata || (knownIata.pseudo && !airport.pseudo)) this.byIata.set(iata, airport);
      }
    }
    for (const sector of reference.sectors) {
      if (sector.callsignPrefix) {
        const prefix = sector.callsignPrefix.toUpperCase();
        if (!this.sectorsByPrefix.has(prefix)) this.sectorsByPrefix.set(prefix, sector);
      }
      const id = sector.id.toUpperCase();
      const known = this.sectorsById.get(id);
      // The entry without a callsign prefix is the sector itself; others are its positions.
      if (!known || (known.callsignPrefix && !sector.callsignPrefix))
        this.sectorsById.set(id, sector);
    }
    for (const uir of reference.uirs) this.uirs.set(uir.id.toUpperCase(), uir);
    for (const boundary of reference.boundaries) {
      const list = this.boundaryMap.get(boundary.id) ?? [];
      list.push(boundary);
      this.boundaryMap.set(boundary.id, list);
    }
  }

  /** An airport by ICAO code, or by IATA/LID for three-letter codes (`JFK` → KJFK). */
  airport(code: string): NetworkAirport | null {
    const upper = code.toUpperCase();
    return this.byIcao.get(upper) ?? (upper.length === 3 ? (this.byIata.get(upper) ?? null) : null);
  }

  /** The airport a station callsign names (`EDDM_N__TWR` → EDDM). */
  stationAirport(callsign: string): NetworkAirport | null {
    const prefix = segments(callsign)[0];
    return prefix ? this.airport(prefix) : null;
  }

  /**
   * The sector of an airspace station: the longest callsign prefix that names a sector position
   * (`LON_S_CTR` → London South), a sector code (`LFFF_CTR`) or an upper airspace (`EURM_CTR`).
   */
  sector(callsign: string): SectorMatch | null {
    const parts = segments(callsign).slice(0, -1);
    for (let n = parts.length; n >= 1; n--) {
      const head = parts.slice(0, n);
      const prefix = head.join('_');
      const sector =
        this.sectorsByPrefix.get(prefix) ??
        this.sectorsById.get(prefix) ??
        this.sectorsById.get(head.join('-'));
      if (sector) return this.match(sector.name, [sector.boundaryId]);
      const uir = this.uirs.get(prefix);
      if (uir) {
        const ids = uir.sectorIds.map((id) => this.sectorsById.get(id)?.boundaryId ?? id);
        return this.match(uir.name, ids);
      }
    }
    return null;
  }

  boundaries(ids: readonly string[]): SectorBoundary[] {
    return [...new Set(ids)].flatMap((id) => this.boundaryMap.get(id) ?? []);
  }

  private match(name: string, boundaryIds: readonly string[]): SectorMatch {
    const known = boundaryIds.filter((id) => this.boundaryMap.has(id));
    const label = this.boundaries(known).find((boundary) => !boundary.oceanic)?.label ?? null;
    return { name, boundaryIds: known, label: label ?? this.boundaries(known)[0]?.label ?? null };
  }
}

/** The stations of one airport, DEL first, and its ATIS. */
export interface AirportStations {
  readonly icao: string;
  /** `null` when the airport is not in the reference data. */
  readonly name: string | null;
  readonly position: GeoPoint | null;
  readonly controllers: readonly NetworkController[];
  readonly atis: readonly NetworkAtis[];
}

export interface EnrouteStation {
  readonly controller: NetworkController;
  readonly sector: SectorMatch | null;
}

/** Online ATC grouped by facility (FR-NET-02). */
export interface StationPicture {
  readonly airports: readonly AirportStations[];
  readonly enroute: readonly EnrouteStation[];
}

const FACILITY_RANK = new Map(CONTROLLER_FACILITIES.map((facility, index) => [facility, index]));
const byFacility = (a: NetworkController, b: NetworkController): number =>
  (FACILITY_RANK.get(a.facility) ?? 0) - (FACILITY_RANK.get(b.facility) ?? 0) ||
  a.callsign.localeCompare(b.callsign);

/**
 * Groups controllers by airport (DEL, GND, TWR, APP, DEP) and lists airspace stations (CTR, FSS)
 * with their sector. Without reference data, airports are keyed by their callsign prefix.
 * Airports with only an ATIS are included: their information is still useful.
 */
export function groupStations(
  snapshot: Pick<NetworkSnapshot, 'controllers' | 'atis'>,
  index: AirspaceIndex | null,
): StationPicture {
  const airports = new Map<
    string,
    {
      icao: string;
      name: string | null;
      position: GeoPoint | null;
      controllers: NetworkController[];
      atis: NetworkAtis[];
    }
  >();
  const entry = (callsign: string) => {
    const located = index?.stationAirport(callsign) ?? null;
    const icao = located?.icao ?? segments(callsign)[0] ?? callsign;
    let group = airports.get(icao);
    if (!group) {
      group = {
        icao,
        name: located?.name ?? null,
        position: located?.position ?? null,
        controllers: [],
        atis: [],
      };
      airports.set(icao, group);
    }
    return group;
  };
  const enroute: EnrouteStation[] = [];
  for (const controller of snapshot.controllers) {
    if (isAirportFacility(controller.facility))
      entry(controller.callsign).controllers.push(controller);
    else enroute.push({ controller, sector: index?.sector(controller.callsign) ?? null });
  }
  for (const atis of snapshot.atis) entry(atis.callsign).atis.push(atis);
  return {
    airports: [...airports.values()]
      .map((group) => ({
        ...group,
        controllers: group.controllers.sort(byFacility),
        atis: group.atis.sort((a, b) => a.callsign.localeCompare(b.callsign)),
      }))
      .sort((a, b) => a.icao.localeCompare(b.icao)),
    enroute: enroute.sort((a, b) => byFacility(a.controller, b.controller)),
  };
}

/** Distance in NM from a position, `null` when the airport is not located. */
export function distanceToNm(from: GeoPoint, to: GeoPoint | null): number | null {
  return to ? metersToNauticalMiles(distanceBetween(from, to)) : null;
}

/** Approach coverage drawn as a circle (TRACON outlines are not in the reference data). */
export const APPROACH_COVERAGE_NM = 30;

/** A closed ring around `center`, for coverage circles. */
export function circleRing(center: GeoPoint, radiusNm: number, steps = 48): GeoPoint[] {
  const radius = nauticalMilesToMeters(nauticalMiles(radiusNm));
  const ring: GeoPoint[] = [];
  for (let step = 0; step <= steps; step++)
    ring.push(destinationPoint(center, (360 * step) / steps, radius));
  return ring;
}

/** Ground speed under which a network pilot is drawn as on the ground (no AGL in the feed). */
export const NETWORK_GROUND_SPEED_KT = 40;

/** A network pilot as a traffic target for the map. */
export function networkTrafficTarget(pilot: NetworkPilot): TrafficTarget {
  return {
    id: `network:${pilot.callsign}`,
    callsign: pilot.callsign,
    aircraftType: pilot.flightPlan?.aircraftType ?? null,
    position: pilot.position,
    altitudeFt: pilot.altitudeFt,
    headingTrue: pilot.headingTrue,
    groundSpeedKt: pilot.groundSpeedKt,
    verticalSpeedFpm: 0, // not in the feed
    onGround: pilot.groundSpeedKt < NETWORK_GROUND_SPEED_KT,
    source: 'network',
  };
}

/** What the network shows of one member right now. */
export type PilotSessionStatus = 'flying' | 'controlling' | 'prefiled' | 'offline';

export interface PilotSession {
  readonly cid: number;
  readonly status: PilotSessionStatus;
  readonly pilot: NetworkPilot | null;
  readonly prefile: NetworkPrefile | null;
  readonly controller: NetworkController | null;
}

/** Finds a member in a snapshot: connected as a pilot, as ATC, or with a prefiled plan. */
export function pilotSession(
  snapshot: Pick<NetworkSnapshot, 'pilots' | 'controllers' | 'prefiles'>,
  cid: number,
): PilotSession {
  const pilot = snapshot.pilots.find((p) => p.cid === cid) ?? null;
  const controller = snapshot.controllers.find((c) => c.cid === cid) ?? null;
  const prefile = snapshot.prefiles.find((p) => p.cid === cid) ?? null;
  const status: PilotSessionStatus = pilot
    ? 'flying'
    : controller
      ? 'controlling'
      : prefile
        ? 'prefiled'
        : 'offline';
  return { cid, status, pilot, prefile, controller };
}

/** Whether a position lies inside a sector outline (ray casting on lat/lon; fine below 80°). */
export function isInsideBoundary(point: GeoPoint, boundary: SectorBoundary): boolean {
  let inside = false;
  for (const ring of boundary.rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i];
      const b = ring[j];
      if (!a || !b) continue;
      if (
        a.lat > point.lat !== b.lat > point.lat &&
        point.lon < ((b.lon - a.lon) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lon
      )
        inside = !inside;
    }
  }
  return inside;
}
