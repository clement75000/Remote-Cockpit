import { z } from 'zod';

export const mapTileSourceDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  kind: z.literal('raster'),
  tiles: z.array(z.string().min(1)).min(1),
  tileSize: z.union([z.literal(256), z.literal(512)]),
  minZoom: z.number().int().min(0),
  maxZoom: z.number().int().max(24),
  attribution: z.string(),
});
export type MapTileSourceDto = z.infer<typeof mapTileSourceDtoSchema>;

export const mapTerrainSourceDtoSchema = mapTileSourceDtoSchema.extend({
  kind: z.literal('raster-dem'),
  /** How a pixel's colour holds the height. */
  encoding: z.enum(['terrarium', 'mapbox']),
});
export type MapTerrainSourceDto = z.infer<typeof mapTerrainSourceDtoSchema>;

/** `GET /api/v1/map/sources`: base maps configured on the server. Empty = no base map. */
export const mapSourcesResponseSchema = z.object({
  sources: z.array(mapTileSourceDtoSchema),
  /** Ground heights for the 3D view; `null` (also from a server that has none to say) = flat. */
  terrain: mapTerrainSourceDtoSchema.nullable().default(null),
});
export type MapSourcesResponse = z.infer<typeof mapSourcesResponseSchema>;
