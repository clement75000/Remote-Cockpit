import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { AirportCache, CachedAirport } from '@remote-cockpit/application';
import { parseIcao, type AirportSourceData, type Icao } from '@remote-cockpit/maps';
import { isNotFound, readJsonFile, writeJsonAtomic } from './json-file';

/**
 * Cached airport source data, one JSON file per airport (`<dir>/LFPG.json`). The file is
 * validated on read: an unreadable or outdated file is treated as a cache miss, never as an
 * error, and is simply overwritten by the next fetch.
 */
const SCHEMA_VERSION = 1;

const point = z.object({ lat: z.number(), lon: z.number() });
const line = z.array(point);
const sourceDataSchema = z.object({
  icao: z.string(),
  iata: z.string().nullable(),
  name: z.string(),
  reference: point,
  elevationM: z.number().nullable(),
  runways: z.array(
    z.object({
      id: z.string(),
      ref: z.string().nullable(),
      centerline: line,
      widthM: z.number().nullable(),
      surface: z.string().nullable(),
    }),
  ),
  taxiways: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['taxiway', 'taxilane']),
      name: z.string().nullable(),
      centerline: line,
      widthM: z.number().nullable(),
    }),
  ),
  areas: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['apron', 'terminal']),
      name: z.string().nullable(),
      outline: line,
    }),
  ),
  stands: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['stand', 'gate']),
      name: z.string().nullable(),
      position: point,
    }),
  ),
  holdingPoints: z.array(
    z.object({ id: z.string(), name: z.string().nullable(), position: point }),
  ),
  hotspots: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      position: point,
      description: z.string().nullable(),
    }),
  ),
  source: z.object({ provider: z.string(), attribution: z.string(), fetchedAt: z.number() }),
}) satisfies z.ZodType<AirportSourceData>;

const fileSchema = z.object({
  version: z.literal(SCHEMA_VERSION),
  storedAt: z.number(),
  data: sourceDataSchema,
});

export class JsonFileAirportCache implements AirportCache {
  constructor(private readonly directory: string) {}

  async read(icao: Icao): Promise<CachedAirport | null> {
    const stored = await readJsonFile(this.pathFor(icao), fileSchema);
    return stored && { data: stored.data, storedAt: stored.storedAt };
  }

  async write(icao: Icao, entry: CachedAirport): Promise<void> {
    const body = { version: SCHEMA_VERSION, storedAt: entry.storedAt, data: entry.data };
    await writeJsonAtomic(this.pathFor(icao), body);
  }

  async list(): Promise<readonly CachedAirport[]> {
    let names: string[];
    try {
      names = await readdir(this.directory);
    } catch (error) {
      if (isNotFound(error)) return [];
      throw error;
    }
    const entries: CachedAirport[] = [];
    for (const name of names) {
      // Skips `.tmp` leftovers and foreign files.
      const icao = name.endsWith('.json') ? parseIcao(name.slice(0, -'.json'.length)) : null;
      if (!icao?.ok) continue;
      const entry = await this.read(icao.value);
      if (entry) entries.push(entry);
    }
    return entries;
  }

  // `Icao` is validated (`^[A-Z][A-Z0-9]{3}$`), so it is always a safe file name.
  private pathFor(icao: Icao): string {
    return join(this.directory, `${icao}.json`);
  }
}
