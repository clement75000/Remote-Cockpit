import type { GeoPoint } from '../geo';
import type { Timestamp } from '../units';

/**
 * Online network (VATSIM) model, normalised from the public data feed by the adapter (ACL). Plain
 * unit-suffixed numbers, like `TrafficTarget`: these values cross the wire unchanged. Read-only
 * awareness data: nothing here is ever sent to the network (FR-NET-07).
 */

/** ATC positions, in the order a departing aircraft meets them (FR-NET-02). */
export const CONTROLLER_FACILITIES = ['DEL', 'GND', 'TWR', 'APP', 'DEP', 'CTR', 'FSS'] as const;
export type ControllerFacility = (typeof CONTROLLER_FACILITIES)[number];

/** Facilities that belong to one airport; CTR and FSS cover airspace. */
export const AIRPORT_FACILITIES: readonly ControllerFacility[] = [
  'DEL',
  'GND',
  'TWR',
  'APP',
  'DEP',
];

export const isAirportFacility = (facility: ControllerFacility): boolean =>
  AIRPORT_FACILITIES.includes(facility);

/** A filed (or prefiled) flight plan, as the pilot filed it. */
export interface NetworkFlightPlan {
  readonly flightRules: 'IFR' | 'VFR';
  /** ICAO type designator (`A20N`). */
  readonly aircraftType: string | null;
  readonly departure: string | null;
  readonly arrival: string | null;
  readonly alternate: string | null;
  /** Cruise level as filed (`FL370`, `37000`, `A045`). */
  readonly cruiseAltitude: string | null;
  readonly cruiseTasKt: number | null;
  readonly route: string;
  readonly remarks: string;
  /** Squawk assigned by ATC (or the network) for this flight; `null` until assigned. */
  readonly assignedSquawk: string | null;
  /** Estimated off-block time, `HHMM` UTC. */
  readonly departureTime: string | null;
  /** `HHMM`. */
  readonly enrouteTime: string | null;
  readonly fuelTime: string | null;
  /** Incremented by the network each time the plan is amended. */
  readonly revision: number;
}

/** A pilot connected to the network. */
export interface NetworkPilot {
  readonly cid: number;
  readonly callsign: string;
  readonly server: string;
  /** Pilot rating short name (`PPL`, `IR`…); `null` when unknown. */
  readonly pilotRating: string | null;
  readonly position: GeoPoint;
  readonly altitudeFt: number;
  readonly groundSpeedKt: number;
  readonly headingTrue: number;
  /** Code set on the transponder, as reported by the pilot client. */
  readonly transponder: string;
  readonly qnhHpa: number | null;
  readonly flightPlan: NetworkFlightPlan | null;
  readonly logonAt: Timestamp;
}

/** A flight plan filed before connecting. */
export interface NetworkPrefile {
  readonly cid: number;
  readonly callsign: string;
  readonly flightPlan: NetworkFlightPlan;
}

/** A controller position (observers and positions without a primary frequency are left out). */
export interface NetworkController {
  readonly cid: number;
  readonly callsign: string;
  readonly facility: ControllerFacility;
  /** `121.900`, as published (8.33 kHz channel names included). */
  readonly frequency: string;
  /** Controller rating short name (`S2`, `C1`…). */
  readonly rating: string | null;
  /** Controller information lines (the "text ATIS" of a position). */
  readonly info: readonly string[];
  readonly logonAt: Timestamp;
}

/** An ATIS station (`LFPG_ATIS`, `EGLL_D_ATIS`). */
export interface NetworkAtis {
  readonly cid: number;
  readonly callsign: string;
  readonly frequency: string;
  /** Information letter, `null` when the station does not publish one. */
  readonly code: string | null;
  readonly lines: readonly string[];
  readonly logonAt: Timestamp;
}

/** One picture of the network, as published by the feed (about every 15 s). */
export interface NetworkSnapshot {
  /** When the network generated this picture. */
  readonly updatedAt: Timestamp;
  readonly pilots: readonly NetworkPilot[];
  readonly controllers: readonly NetworkController[];
  readonly atis: readonly NetworkAtis[];
  readonly prefiles: readonly NetworkPrefile[];
}

/** Public profile of a network member (no personal details beyond what the network publishes). */
export interface NetworkMember {
  readonly cid: number;
  /** Pilot rating short name (`PPL`…), `null` when the network does not say. */
  readonly pilotRating: string | null;
  /** Controller rating short name (`OBS`, `S1`…). */
  readonly atcRating: string | null;
  readonly region: string | null;
  readonly division: string | null;
  readonly registeredAt: Timestamp | null;
  /** Total hours connected as a pilot / as a controller. */
  readonly pilotHours: number | null;
  readonly atcHours: number | null;
}
