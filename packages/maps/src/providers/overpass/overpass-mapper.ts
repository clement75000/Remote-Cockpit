import { type GeoPoint, METERS_PER_FOOT, toRadians } from '@remote-cockpit/domain';
import type {
  AirportSourceData,
  AirportSummary,
  AreaSource,
  HoldingPointSource,
  RunwaySource,
  StandSource,
  TaxiwaySource,
} from '../../core/airport/airport';
import type { BoundingBox } from './overpass-queries';
import type {
  OverpassBounds,
  OverpassElement,
  OverpassNode,
  OverpassRelation,
  OverpassWay,
} from './overpass-schema';

/**
 * Anti-corruption layer: OpenStreetMap `aeroway=*` tagging → airport source data. OSM tag names
 * stop here (docs/architecture/04-domain-model.md §6.1).
 * Tagging reference: https://wiki.openstreetmap.org/wiki/Aeroways
 */

export const OSM_ATTRIBUTION = '© OpenStreetMap contributors (ODbL)';

type Aerodrome = OverpassNode | OverpassWay | OverpassRelation;

const isAerodrome = (e: OverpassElement): e is Aerodrome =>
  e.type !== 'area' && e.tags?.aeroway === 'aerodrome';

const boundsArea = (b: OverpassBounds | undefined): number =>
  b ? (b.maxlat - b.minlat) * (b.maxlon - b.minlon) : 0;

/** Several elements can carry the same ICAO (a node and an outline): the largest outline wins. */
export function pickAerodrome(elements: readonly OverpassElement[]): Aerodrome | null {
  const candidates = elements.filter(isAerodrome);
  if (candidates.length === 0) return null;
  return candidates.reduce((best, e) =>
    boundsArea(e.type === 'node' ? undefined : e.bounds) >
    boundsArea(best.type === 'node' ? undefined : best.bounds)
      ? e
      : best,
  );
}

/** Aerodrome position: the node itself, the outline's centre, or the middle of its bounds. */
export function aerodromeReference(aerodrome: Aerodrome): GeoPoint | null {
  if (aerodrome.type === 'node') return { lat: aerodrome.lat, lon: aerodrome.lon };
  if (aerodrome.center) return aerodrome.center;
  const { bounds } = aerodrome;
  return bounds
    ? { lat: (bounds.minlat + bounds.maxlat) / 2, lon: (bounds.minlon + bounds.maxlon) / 2 }
    : null;
}

/** Radius used around aerodromes mapped only as a point (no outline). */
const POINT_AERODROME_HALF_SIZE_DEG = 0.03;
/** Margin around an outline, for holding points or stands drawn just outside it. */
const BOUNDS_MARGIN_DEG = 0.003;

export function aerodromeBoundingBox(aerodrome: Aerodrome): BoundingBox | null {
  const bounds = aerodrome.type === 'node' ? undefined : aerodrome.bounds;
  if (bounds) {
    return {
      south: bounds.minlat - BOUNDS_MARGIN_DEG,
      west: bounds.minlon - BOUNDS_MARGIN_DEG,
      north: bounds.maxlat + BOUNDS_MARGIN_DEG,
      east: bounds.maxlon + BOUNDS_MARGIN_DEG,
    };
  }
  const reference = aerodromeReference(aerodrome);
  if (!reference) return null;
  const lonHalf = POINT_AERODROME_HALF_SIZE_DEG / Math.cos(toRadians(reference.lat));
  return {
    south: reference.lat - POINT_AERODROME_HALF_SIZE_DEG,
    west: reference.lon - lonHalf,
    north: reference.lat + POINT_AERODROME_HALF_SIZE_DEG,
    east: reference.lon + lonHalf,
  };
}

/** `45`, `45 m`, `45.5`, `150 ft` → metres. */
export function parseWidth(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(m|ft|')?\s*$/i.exec(value);
  if (!match?.[1]) return null;
  const amount = Number(match[1]);
  const unit = match[2]?.toLowerCase();
  const metres = unit === 'ft' || unit === "'" ? amount * METERS_PER_FOOT : amount;
  return metres > 0 && metres < 200 ? metres : null;
}

const parseElevation = (value: string | undefined): number | null => {
  if (!value) return null;
  const amount = Number.parseFloat(value);
  return Number.isFinite(amount) ? amount : null;
};

const cleanName = (value: string | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? null : trimmed;
};

const geometry = (
  points: readonly ({ lat: number; lon: number } | null)[] | undefined,
): GeoPoint[] =>
  (points ?? []).filter((p): p is GeoPoint => p !== null).map((p) => ({ lat: p.lat, lon: p.lon }));

const isClosed = (line: readonly GeoPoint[]): boolean => {
  const first = line[0];
  const last = line.at(-1);
  return line.length > 3 && !!first && !!last && first.lat === last.lat && first.lon === last.lon;
};

/** OSM sometimes maps runways and taxiways as areas: only centrelines are routable. */
const isAreaFeature = (way: OverpassWay, line: readonly GeoPoint[]): boolean =>
  way.tags?.area === 'yes' || isClosed(line);

const midpoint = (line: readonly GeoPoint[]): GeoPoint | null =>
  line[Math.floor(line.length / 2)] ?? null;

export interface MappedFeatures {
  readonly runways: RunwaySource[];
  readonly taxiways: TaxiwaySource[];
  readonly areas: AreaSource[];
  readonly stands: StandSource[];
  readonly holdingPoints: HoldingPointSource[];
}

export function mapFeatures(elements: readonly OverpassElement[]): MappedFeatures {
  const result: MappedFeatures = {
    runways: [],
    taxiways: [],
    areas: [],
    stands: [],
    holdingPoints: [],
  };
  for (const element of elements) {
    if (element.type === 'area') continue;
    const aeroway = element.tags?.aeroway;
    const ref = cleanName(element.tags?.ref);
    const name = ref ?? cleanName(element.tags?.name);
    const id = `osm:${element.type}/${String(element.id)}`;

    if (element.type === 'node') {
      const position = { lat: element.lat, lon: element.lon };
      if (aeroway === 'parking_position' || aeroway === 'gate')
        result.stands.push({ id, kind: aeroway === 'gate' ? 'gate' : 'stand', name, position });
      else if (aeroway === 'holding_position') result.holdingPoints.push({ id, name, position });
      continue;
    }

    if (element.type === 'relation') {
      if (aeroway !== 'apron' && aeroway !== 'terminal') continue;
      // Multipolygon: each closed outer member becomes its own area.
      for (const member of element.members ?? []) {
        const outline = geometry(member.geometry);
        if (member.role === 'outer' && isClosed(outline))
          result.areas.push({ id: `${id}#${String(member.ref)}`, kind: aeroway, name, outline });
      }
      continue;
    }

    const line = geometry(element.geometry);
    if (line.length < 2) continue;
    const kind = aeroway ?? '';
    switch (kind) {
      case 'runway':
        // Helicopter FATOs are tagged as runways with `H` designators: not for aeroplanes.
        if (!isAreaFeature(element, line) && !/^H/i.test(ref ?? ''))
          result.runways.push({
            id,
            ref,
            centerline: line,
            widthM: parseWidth(element.tags?.width),
            surface: cleanName(element.tags?.surface),
          });
        break;
      case 'taxiway':
      case 'taxilane':
        if (!isAreaFeature(element, line))
          result.taxiways.push({
            id,
            kind,
            name,
            centerline: line,
            widthM: parseWidth(element.tags?.width),
          });
        break;
      case 'apron':
      case 'terminal':
        if (isClosed(line)) result.areas.push({ id, kind, name, outline: line });
        break;
      case 'parking_position': {
        // The stand line runs from the taxilane to the stop position: the stand is its end.
        const position = line.at(-1);
        if (position) result.stands.push({ id, kind: 'stand', name, position });
        break;
      }
      case 'holding_position': {
        const position = midpoint(line);
        if (position) result.holdingPoints.push({ id, name, position });
        break;
      }
      default:
        break;
    }
  }
  return result;
}

export function mapAirport(
  aerodrome: Aerodrome,
  features: readonly OverpassElement[],
  fetchedAt: number,
): AirportSourceData | null {
  const reference = aerodromeReference(aerodrome);
  const icao = cleanName(aerodrome.tags?.icao)?.toUpperCase();
  if (!reference || !icao) return null;
  return {
    icao,
    iata: cleanName(aerodrome.tags?.iata),
    name: cleanName(aerodrome.tags?.name) ?? icao,
    reference,
    elevationM: parseElevation(aerodrome.tags?.ele),
    ...mapFeatures(features),
    // OSM has no established hotspot tagging; hotspots come from charted sources later.
    hotspots: [],
    source: { provider: 'overpass', attribution: OSM_ATTRIBUTION, fetchedAt },
  };
}

export function mapAirportSummaries(elements: readonly OverpassElement[]): AirportSummary[] {
  const byIcao = new Map<string, AirportSummary>();
  for (const element of elements) {
    if (!isAerodrome(element)) continue;
    const icao = cleanName(element.tags?.icao)?.toUpperCase();
    const reference = aerodromeReference(element);
    if (!icao || !reference || byIcao.has(icao)) continue;
    byIcao.set(icao, { icao, name: cleanName(element.tags?.name) ?? icao, reference });
  }
  return [...byIcao.values()];
}
