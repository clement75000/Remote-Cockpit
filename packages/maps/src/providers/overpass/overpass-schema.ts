import { z } from 'zod';

/**
 * Overpass API JSON (https://dev.overpass-api.de/output_formats.html#json). Only the fields the
 * airport mapper reads are declared; anything else is ignored. External input is validated here
 * so the mapper can rely on its shape.
 */
const latLon = z.object({ lat: z.number(), lon: z.number() });
const tags = z.record(z.string(), z.string()).optional();
const bounds = z.object({
  minlat: z.number(),
  minlon: z.number(),
  maxlat: z.number(),
  maxlon: z.number(),
});

const node = z.object({
  type: z.literal('node'),
  id: z.number(),
  lat: z.number(),
  lon: z.number(),
  tags,
});
const way = z.object({
  type: z.literal('way'),
  id: z.number(),
  tags,
  center: latLon.optional(),
  bounds: bounds.optional(),
  nodes: z.array(z.number()).optional(),
  // Entries can be null when a node is missing from the extract.
  geometry: z.array(latLon.nullable()).optional(),
});
const relation = z.object({
  type: z.literal('relation'),
  id: z.number(),
  tags,
  center: latLon.optional(),
  bounds: bounds.optional(),
  members: z
    .array(
      z.object({
        type: z.string(),
        ref: z.number(),
        role: z.string(),
        geometry: z.array(latLon.nullable()).optional(),
      }),
    )
    .optional(),
});
const area = z.object({ type: z.literal('area'), id: z.number() });

export const overpassElementSchema = z.discriminatedUnion('type', [node, way, relation, area]);
export type OverpassElement = z.infer<typeof overpassElementSchema>;
export type OverpassNode = z.infer<typeof node>;
export type OverpassWay = z.infer<typeof way>;
export type OverpassRelation = z.infer<typeof relation>;
export type OverpassBounds = z.infer<typeof bounds>;

export const overpassResponseSchema = z.object({
  elements: z.array(overpassElementSchema),
  /** Present when the server ran out of time or memory: the result is then incomplete. */
  remark: z.string().optional(),
});
export type OverpassResponse = z.infer<typeof overpassResponseSchema>;
