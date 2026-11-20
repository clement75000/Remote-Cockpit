import type { GeoPoint } from '@remote-cockpit/domain';
import { err, ok, type Brand, type Result } from '@remote-cockpit/shared';

/**
 * Airport model (docs/architecture/04-domain-model.md §6.7).
 *
 * The model crosses the wire unchanged (server → tablet), so lengths are plain numbers with a
 * unit suffix (`widthM`, `elevationFt`) instead of branded types, and every collection is plain
 * JSON. Coordinates are WGS84 throughout (ADR-0006).
 */

/** Four-character ICAO location indicator, upper case (e.g. `LFPG`). */
export type Icao = Brand<string, 'Icao'>;

export interface IcaoError {
  readonly kind: 'invalidIcao';
  readonly value: string;
}

const ICAO_PATTERN = /^[A-Z][A-Z0-9]{3}$/;

export function parseIcao(value: string): Result<Icao, IcaoError> {
  const normalized = value.trim().toUpperCase();
  return ICAO_PATTERN.test(normalized)
    ? ok(normalized as Icao)
    : err({ kind: 'invalidIcao', value });
}

// ---------------------------------------------------------------------------------------------
// Source data: what an airport data provider delivers, before any derivation.
// ---------------------------------------------------------------------------------------------

export interface RunwaySource {
  readonly id: string;
  /** Designator pair as published, e.g. `08L/26R`; `null` when the source has none. */
  readonly ref: string | null;
  /** Centreline from one threshold to the other. */
  readonly centerline: readonly GeoPoint[];
  readonly widthM: number | null;
  readonly surface: string | null;
}

export type TaxiwayKind = 'taxiway' | 'taxilane';

export interface TaxiwaySource {
  readonly id: string;
  readonly kind: TaxiwayKind;
  /** Published identifier, e.g. `A3`; `null` for unnamed lead-ins. */
  readonly name: string | null;
  readonly centerline: readonly GeoPoint[];
  readonly widthM: number | null;
}

export type AreaKind = 'apron' | 'terminal';

export interface AreaSource {
  readonly id: string;
  readonly kind: AreaKind;
  readonly name: string | null;
  /** Outer ring. */
  readonly outline: readonly GeoPoint[];
}

export type StandKind = 'stand' | 'gate';

export interface StandSource {
  readonly id: string;
  readonly kind: StandKind;
  readonly name: string | null;
  readonly position: GeoPoint;
}

export interface HoldingPointSource {
  readonly id: string;
  readonly name: string | null;
  readonly position: GeoPoint;
}

export interface HotspotSource {
  readonly id: string;
  readonly name: string;
  readonly position: GeoPoint;
  readonly description: string | null;
}

export interface AirportDataSourceInfo {
  /** Provider id, e.g. `overpass`. */
  readonly provider: string;
  /** Attribution the data licence requires (shown on the map). */
  readonly attribution: string;
  /** When the provider delivered the data (ms since epoch). */
  readonly fetchedAt: number;
}

export interface AirportSourceData {
  readonly icao: string;
  readonly iata: string | null;
  readonly name: string;
  readonly reference: GeoPoint;
  readonly elevationM: number | null;
  readonly runways: readonly RunwaySource[];
  readonly taxiways: readonly TaxiwaySource[];
  readonly areas: readonly AreaSource[];
  readonly stands: readonly StandSource[];
  readonly holdingPoints: readonly HoldingPointSource[];
  readonly hotspots: readonly HotspotSource[];
  readonly source: AirportDataSourceInfo;
}

/** Lightweight result of an airport search. */
export interface AirportSummary {
  readonly icao: string;
  readonly name: string;
  readonly reference: GeoPoint;
}

/** Why airport data could not be delivered. */
export type AirportDataError =
  | { readonly kind: 'notFound'; readonly icao: string }
  /** Provider unreachable, overloaded or timed out: worth retrying later. */
  | { readonly kind: 'unavailable'; readonly reason: string }
  /** Provider answered with something unusable. */
  | { readonly kind: 'invalidData'; readonly reason: string };

// ---------------------------------------------------------------------------------------------
// Built model: source data plus derived facts (runway ends, holding-point runways, quality).
// ---------------------------------------------------------------------------------------------

export interface RunwayEnd {
  /** e.g. `26R`. */
  readonly designator: string;
  readonly threshold: GeoPoint;
  /** True heading of a take-off from this threshold. */
  readonly headingTrue: number;
}

export interface Runway {
  readonly id: string;
  /** Both designators, e.g. `08L/26R`. */
  readonly name: string;
  /** `ends[0]` is the first centreline point; `ends[1]` the last. */
  readonly ends: readonly [RunwayEnd, RunwayEnd];
  readonly centerline: readonly GeoPoint[];
  readonly widthM: number;
  readonly lengthM: number;
  readonly surface: string | null;
}

export interface Taxiway {
  readonly id: string;
  readonly kind: TaxiwayKind;
  readonly name: string | null;
  readonly centerline: readonly GeoPoint[];
  readonly widthM: number;
}

export interface AirportArea {
  readonly id: string;
  readonly kind: AreaKind;
  readonly name: string | null;
  readonly outline: readonly GeoPoint[];
}

export interface Stand {
  readonly id: string;
  readonly kind: StandKind;
  readonly name: string | null;
  readonly position: GeoPoint;
}

export interface HoldingPoint {
  readonly id: string;
  readonly name: string | null;
  readonly position: GeoPoint;
  /** Runway this point protects (`08L/26R`), when it lies close enough to one. */
  readonly runway: string | null;
}

export type Hotspot = HotspotSource;

/** Data-quality facts (risk R6): shown to the pilot rather than hidden. */
export interface AirportDataQuality {
  readonly unnamedTaxiways: number;
  /** Connected components of the taxi graph; 1 is ideal. */
  readonly taxiGraphComponents: number;
  /** Share of taxi-graph nodes in the largest component, 0..1. */
  readonly largestComponentShare: number;
  readonly warnings: readonly string[];
}

export interface Airport {
  readonly icao: string;
  readonly iata: string | null;
  readonly name: string;
  readonly reference: GeoPoint;
  readonly elevationFt: number | null;
  readonly runways: readonly Runway[];
  readonly taxiways: readonly Taxiway[];
  readonly areas: readonly AirportArea[];
  readonly stands: readonly Stand[];
  readonly holdingPoints: readonly HoldingPoint[];
  readonly hotspots: readonly Hotspot[];
  readonly source: AirportDataSourceInfo;
  readonly quality: AirportDataQuality;
}
