import { distanceBetween, type GeoPoint } from '@remote-cockpit/domain';
import type { Runway, Taxiway } from './airport';

/**
 * Taxi graph (docs/architecture/04-domain-model.md §6.7): the network the taxi assistant routes
 * over in Phase 4. Taxiways, taxilanes and runways are all edges, because a clearance may include
 * a runway crossing or a backtrack.
 *
 * Topology comes from shared vertices: two centrelines are connected where they share a point,
 * which is how airport data (OSM and AMDB alike) models intersections. Vertices are matched on
 * coordinates rounded to 1e-7° (about 1 cm), so the graph is provider-independent.
 */
export type TaxiEdgeKind = 'taxiway' | 'taxilane' | 'runway';

export interface TaxiNode {
  readonly id: number;
  readonly position: GeoPoint;
}

export interface TaxiEdge {
  readonly from: number;
  readonly to: number;
  /** Taxiway name or runway name (`08L/26R`); `null` for unnamed lead-ins. */
  readonly name: string | null;
  readonly kind: TaxiEdgeKind;
  readonly lengthM: number;
}

export interface TaxiGraph {
  readonly nodes: readonly TaxiNode[];
  readonly edges: readonly TaxiEdge[];
  /** Edge indices touching each node, indexed by node id. */
  readonly adjacency: readonly (readonly number[])[];
}

const vertexKey = (p: GeoPoint): string => `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;

interface PathInput {
  readonly name: string | null;
  readonly kind: TaxiEdgeKind;
  readonly centerline: readonly GeoPoint[];
}

export function buildTaxiGraph(
  taxiways: readonly Taxiway[],
  runways: readonly Runway[],
): TaxiGraph {
  const nodes: TaxiNode[] = [];
  const edges: TaxiEdge[] = [];
  const adjacency: number[][] = [];
  const index = new Map<string, number>();

  const nodeFor = (position: GeoPoint): number => {
    const key = vertexKey(position);
    const existing = index.get(key);
    if (existing !== undefined) return existing;
    const id = nodes.length;
    nodes.push({ id, position });
    adjacency.push([]);
    index.set(key, id);
    return id;
  };

  const paths: PathInput[] = [
    ...taxiways.map((t) => ({ name: t.name, kind: t.kind, centerline: t.centerline })),
    ...runways.map((r) => ({ name: r.name, kind: 'runway' as const, centerline: r.centerline })),
  ];
  for (const path of paths) {
    for (let i = 1; i < path.centerline.length; i += 1) {
      const a = path.centerline[i - 1];
      const b = path.centerline[i];
      if (!a || !b) continue;
      const from = nodeFor(a);
      const to = nodeFor(b);
      if (from === to) continue;
      const edge = edges.length;
      edges.push({ from, to, name: path.name, kind: path.kind, lengthM: distanceBetween(a, b) });
      adjacency[from]?.push(edge);
      adjacency[to]?.push(edge);
    }
  }
  return { nodes, edges, adjacency };
}

/** Sizes of the graph's connected components, largest first. */
export function connectedComponentSizes(graph: TaxiGraph): number[] {
  const seen = new Uint8Array(graph.nodes.length);
  const sizes: number[] = [];
  for (const start of graph.nodes) {
    if (seen[start.id]) continue;
    seen[start.id] = 1;
    let size = 0;
    const stack = [start.id];
    while (stack.length > 0) {
      const node = stack.pop();
      if (node === undefined) break;
      size += 1;
      for (const edgeIndex of graph.adjacency[node] ?? []) {
        const edge = graph.edges[edgeIndex];
        if (!edge) continue;
        const next = edge.from === node ? edge.to : edge.from;
        if (!seen[next]) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    sizes.push(size);
  }
  return sizes.sort((a, b) => b - a);
}
