import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import type { AirspaceReferenceSource, NetworkSourceError } from '@remote-cockpit/application';
import type {
  AirspaceReference,
  GeoPoint,
  NetworkAirport,
  NetworkSector,
  NetworkUir,
  SectorBoundary,
} from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import { getJson, getText, type VatsimHttpOptions } from './http';

/**
 * VATSpy data project adapter (https://github.com/vatsimnetwork/vatspy-data-project): airports
 * and airspace sectors, the reference used by VATSIM maps to place stations. VATSIM's map-data
 * endpoint names the current release. The parsed result is cached on disk and refreshed weekly;
 * a stale cache is used when the download fails.
 */
export const DEFAULT_VATSIM_MAP_DATA_URL = 'https://api.vatsim.net/api/map_data/';
const CACHE_VERSION = 1;
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60_000;

/** Parses `VATSpy.dat`: `[Airports]`, `[FIRs]` and `[UIRs]` sections, `|`-separated. */
export function parseVatspyDat(content: string): Omit<AirspaceReference, 'boundaries'> {
  const airports: NetworkAirport[] = [];
  const sectors: NetworkSector[] = [];
  const uirs: NetworkUir[] = [];
  let section = '';
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith(';')) continue;
    if (line.startsWith('[')) {
      section = line.toUpperCase();
      continue;
    }
    const fields = line.split('|').map((field) => field.trim());
    switch (section) {
      case '[AIRPORTS]': {
        const [icao, name, lat, lon, iata, , pseudo] = fields;
        const latitude = Number(lat);
        const longitude = Number(lon);
        if (!icao || !Number.isFinite(latitude) || !Number.isFinite(longitude)) break;
        airports.push({
          icao: icao.toUpperCase(),
          name: name ?? icao,
          position: { lat: latitude, lon: longitude },
          iata: iata ? iata.toUpperCase() : null,
          pseudo: pseudo === '1',
        });
        break;
      }
      case '[FIRS]': {
        const [id, name, prefix, boundary] = fields;
        if (!id) break;
        sectors.push({
          id: id.toUpperCase(),
          name: name ?? id,
          callsignPrefix: prefix ? prefix.toUpperCase() : null,
          boundaryId: (boundary === undefined || boundary === '' ? id : boundary).toUpperCase(),
        });
        break;
      }
      case '[UIRS]': {
        const [id, name, firs] = fields;
        if (!id) break;
        uirs.push({
          id: id.toUpperCase(),
          name: name ?? id,
          sectorIds: (firs ?? '')
            .split(',')
            .map((fir) => fir.trim().toUpperCase())
            .filter(Boolean),
        });
        break;
      }
      default:
        break; // [Countries], [IDL]: not used
    }
  }
  return { airports, sectors, uirs };
}

const position = z.tuple([z.number(), z.number()]).rest(z.number());
const ring = z.array(position);
const featureSchema = z.object({
  properties: z.object({
    id: z.string(),
    oceanic: z.union([z.string(), z.number(), z.boolean()]).optional(),
    label_lat: z.union([z.string(), z.number()]).optional(),
    label_lon: z.union([z.string(), z.number()]).optional(),
  }),
  geometry: z.discriminatedUnion('type', [
    z.object({ type: z.literal('Polygon'), coordinates: z.array(ring) }),
    z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(z.array(ring)) }),
  ]),
});
const collectionSchema = z.object({ features: z.array(z.unknown()) });

const toPoints = (coordinates: z.infer<typeof ring>): GeoPoint[] =>
  coordinates.map(([lon, lat]) => ({ lat, lon }));

/** Parses `Boundaries.geojson`: the outer ring of each polygon, the label position. */
export function parseBoundaries(document: unknown): SectorBoundary[] {
  const collection = collectionSchema.safeParse(document);
  if (!collection.success) return [];
  return collection.data.features.flatMap((raw) => {
    const feature = featureSchema.safeParse(raw);
    if (!feature.success) return [];
    const { properties, geometry } = feature.data;
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const rings = polygons.flatMap((polygon) => (polygon[0] ? [toPoints(polygon[0])] : []));
    const first = rings[0]?.[0];
    const lat = Number(properties.label_lat);
    const lon = Number(properties.label_lon);
    const label =
      Number.isFinite(lat) && Number.isFinite(lon) && properties.label_lat !== undefined
        ? { lat, lon }
        : first;
    if (!label) return [];
    return [
      {
        id: properties.id.toUpperCase(),
        oceanic:
          properties.oceanic === '1' || properties.oceanic === 1 || properties.oceanic === true,
        label,
        rings,
      },
    ];
  });
}

const mapDataSchema = z.object({
  vatspy_dat_url: z.url(),
  fir_boundaries_geojson_url: z.url(),
});

const point = z.object({ lat: z.number(), lon: z.number() });
const cacheSchema = z.object({
  version: z.literal(CACHE_VERSION),
  fetchedAt: z.number(),
  reference: z.object({
    airports: z.array(
      z.object({
        icao: z.string(),
        name: z.string(),
        position: point,
        iata: z.string().nullable(),
        pseudo: z.boolean(),
      }),
    ),
    sectors: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        callsignPrefix: z.string().nullable(),
        boundaryId: z.string(),
      }),
    ),
    uirs: z.array(z.object({ id: z.string(), name: z.string(), sectorIds: z.array(z.string()) })),
    boundaries: z.array(
      z.object({
        id: z.string(),
        oceanic: z.boolean(),
        label: point,
        rings: z.array(z.array(point)),
      }),
    ),
  }),
});

export interface VatspyAirspaceSourceOptions extends VatsimHttpOptions {
  readonly mapDataUrl?: string;
  /** Where the parsed reference is kept (`RC_DATA_DIR/vatsim/airspace.json`); `null`: no cache. */
  readonly cacheFile: string | null;
  readonly now: () => number;
}

export class VatspyAirspaceSource implements AirspaceReferenceSource {
  constructor(private readonly options: VatspyAirspaceSourceOptions) {}

  async load(): Promise<Result<AirspaceReference, NetworkSourceError>> {
    const cached = await this.readCache();
    if (cached && this.options.now() - cached.fetchedAt < REFRESH_AFTER_MS)
      return ok(cached.reference);
    const downloaded = await this.download();
    if (!downloaded.ok) return cached ? ok(cached.reference) : downloaded;
    await this.writeCache(downloaded.value);
    return downloaded;
  }

  private async download(): Promise<Result<AirspaceReference, NetworkSourceError>> {
    const mapData = await getJson(
      this.options.mapDataUrl ?? DEFAULT_VATSIM_MAP_DATA_URL,
      this.options,
    );
    if (!mapData.ok) return mapData;
    const urls = mapDataSchema.safeParse(mapData.value);
    if (!urls.success)
      return err({ kind: 'invalidData', reason: 'unexpected VATSIM map data format' });
    const [dat, geojson] = await Promise.all([
      getText(urls.data.vatspy_dat_url, this.options),
      getJson(urls.data.fir_boundaries_geojson_url, this.options),
    ]);
    if (!dat.ok) return dat;
    if (!geojson.ok) return geojson;
    const reference = { ...parseVatspyDat(dat.value), boundaries: parseBoundaries(geojson.value) };
    if (reference.airports.length === 0)
      return err({ kind: 'invalidData', reason: 'VATSpy data without airports' });
    return ok(reference);
  }

  private async readCache(): Promise<z.infer<typeof cacheSchema> | null> {
    if (!this.options.cacheFile) return null;
    try {
      const parsed = cacheSchema.safeParse(
        JSON.parse(await readFile(this.options.cacheFile, 'utf8')),
      );
      return parsed.success ? parsed.data : null;
    } catch {
      return null; // missing or unreadable: a cache miss
    }
  }

  private async writeCache(reference: AirspaceReference): Promise<void> {
    const file = this.options.cacheFile;
    if (!file) return;
    try {
      await mkdir(dirname(file), { recursive: true });
      const temporary = `${file}.tmp`;
      await writeFile(
        temporary,
        JSON.stringify({ version: CACHE_VERSION, fetchedAt: this.options.now(), reference }),
      );
      await rename(temporary, file);
    } catch {
      // A cache that cannot be written only costs a download next time.
    }
  }
}
