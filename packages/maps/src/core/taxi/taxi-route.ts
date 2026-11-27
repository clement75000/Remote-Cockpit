import { distanceBetween, type GeoPoint } from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type { Airport, Runway } from '../airport/airport';
import { projectOnSegment, projectionAt } from '../airport/planar';
import type { TaxiEdge, TaxiGraph } from '../airport/taxi-graph';
import {
  formatTaxiInstruction,
  normalizeTaxiwayName,
  type TaxiInstruction,
} from './taxi-instruction';

/**
 * Taxi route resolver (FR-NAV-06, docs/architecture/04-domain-model.md §6.7).
 *
 * Shortest path through the taxi graph that follows the cleared taxiways *in order*. The search
 * runs over (node, progress through the VIA list) pairs, so a taxiway may only be left for the
 * next one in the clearance. Unnamed connectors (common in OSM) are allowed with a penalty;
 * runways are never taxied along, only crossed at intersections, and every crossing is reported
 * with whether the clearance covers it.
 */
export interface TaxiLeg {
  readonly name: string | null;
  readonly lengthM: number;
}

export interface TaxiRunwayCrossing {
  readonly runway: string;
  readonly position: GeoPoint;
  /** Distance from the route start. */
  readonly alongM: number;
  readonly cleared: boolean;
}

export type TaxiLimitKind = 'holdShort' | 'holdingPoint' | 'stand';

export interface TaxiRouteLimit {
  readonly kind: TaxiLimitKind;
  /** e.g. `HOLD SHORT RWY 26L`, `STAND K12`. */
  readonly label: string;
  readonly position: GeoPoint;
  /** No holding point in the data: the position is estimated from the intersection. */
  readonly estimated: boolean;
}

export interface TaxiRoute {
  readonly instruction: TaxiInstruction;
  readonly readback: string;
  /** From the aircraft's position (snapped to the network) to the clearance limit. */
  readonly path: readonly GeoPoint[];
  readonly legs: readonly TaxiLeg[];
  readonly lengthM: number;
  readonly limit: TaxiRouteLimit;
  readonly runwayCrossings: readonly TaxiRunwayCrossing[];
  readonly warnings: readonly string[];
}

export type TaxiRouteError =
  | { readonly kind: 'unknownTaxiway'; readonly name: string }
  | { readonly kind: 'startTooFar' }
  | { readonly kind: 'limitNotFound'; readonly label: string }
  | { readonly kind: 'noRoute' };

/** The aircraft must be this close to the taxi network for a route to start from it. */
export const START_RADIUS_M = 150;
/** Beyond this distance from the network, the route starts with a link from the aircraft. */
const START_LINK_M = 10;
/** A holding point belongs to the route when it lies this close to the last cleared taxiway. */
const HOLDING_POINT_SNAP_M = 40;
const STAND_SNAP_M = 80;
/**
 * Estimated hold-short setbacks when the data has no holding point: 90 m from a runway
 * centreline (ICAO Annex 14 Table 3-2, code C/D instrument runway) and 30 m before an
 * intersecting taxiway.
 */
export const ESTIMATED_RUNWAY_HOLD_M = 90;
export const ESTIMATED_TAXIWAY_HOLD_M = 30;
const UNNAMED_PENALTY = 2;
/** Routing cost of an uncleared runway crossing, in metres of taxiing. */
const UNCLEARED_CROSSING_COST_M = 20_000;
const APPROACH_PENALTY = 1.5;

const sameRunway = (runway: Runway, designator: string): boolean =>
  runway.ends.some((end) => end.designator === designator);

export const runwayCleared = (
  runwayName: string,
  runways: readonly Runway[],
  crossings: readonly string[],
): boolean => {
  const runway = runways.find((r) => r.name === runwayName);
  return runway ? crossings.some((d) => sameRunway(runway, d)) : false;
};

interface Goal {
  readonly stop: GeoPoint;
  readonly setbackM: number;
  readonly estimated: boolean;
}

interface Limit {
  readonly kind: TaxiLimitKind;
  readonly label: string;
  readonly goals: ReadonlyMap<number, Goal>;
  /** Stand and holding-point destinations may be reached off the last cleared taxiway. */
  readonly approach: boolean;
}

interface NodeIndex {
  readonly names: readonly ReadonlySet<string>[];
  readonly runways: readonly ReadonlySet<string>[];
}

function indexNodes(graph: TaxiGraph): NodeIndex {
  const names = graph.nodes.map(() => new Set<string>());
  const runways = graph.nodes.map(() => new Set<string>());
  for (const edge of graph.edges) {
    const target = edge.kind === 'runway' ? runways : names;
    if (edge.name === null) continue;
    const name = edge.kind === 'runway' ? edge.name : normalizeTaxiwayName(edge.name);
    target[edge.from]?.add(name);
    target[edge.to]?.add(name);
  }
  return { names, runways };
}

function nearestNode(
  graph: TaxiGraph,
  point: GeoPoint,
  maxM: number,
  accept: (node: number) => boolean,
): number | null {
  let best: { node: number; distance: number } | null = null;
  for (const node of graph.nodes) {
    if (!accept(node.id)) continue;
    const distance = distanceBetween(point, node.position);
    if (distance <= maxM && (!best || distance < best.distance)) best = { node: node.id, distance };
  }
  return best?.node ?? null;
}

function findLimit(
  airport: Airport,
  graph: TaxiGraph,
  index: NodeIndex,
  instruction: TaxiInstruction,
): Result<Limit, TaxiRouteError> {
  const lastVia = instruction.via.at(-1) ?? '';
  const onLastVia = (node: number) => index.names[node]?.has(lastVia) ?? false;
  const goals = new Map<number, Goal>();

  const runwayHold = (designator: string, label: string, holdName: string | null = null) => {
    const runway = airport.runways.find((r) => sameRunway(r, designator));
    if (!runway) return err<TaxiRouteError>({ kind: 'limitNotFound', label });
    for (const hold of airport.holdingPoints) {
      if (hold.runway !== runway.name) continue;
      if (holdName !== null && normalizeTaxiwayName(hold.name ?? '') !== holdName) continue;
      const node = nearestNode(graph, hold.position, HOLDING_POINT_SNAP_M, onLastVia);
      if (node !== null) goals.set(node, { stop: hold.position, setbackM: 0, estimated: false });
    }
    if (goals.size === 0 && holdName === null) {
      for (const node of graph.nodes)
        if (onLastVia(node.id) && index.runways[node.id]?.has(runway.name))
          goals.set(node.id, {
            stop: node.position,
            setbackM: ESTIMATED_RUNWAY_HOLD_M,
            estimated: true,
          });
    }
    return goals.size > 0
      ? ok<Limit>({ kind: 'holdShort', label, goals, approach: false })
      : err<TaxiRouteError>({ kind: 'limitNotFound', label });
  };

  const { holdShort, destination } = instruction;
  if (holdShort?.kind === 'runway')
    return runwayHold(holdShort.runway, `HOLD SHORT RWY ${holdShort.runway}`);
  if (holdShort?.kind === 'taxiway') {
    const label = `HOLD SHORT TWY ${holdShort.name}`;
    for (const node of graph.nodes)
      if (onLastVia(node.id) && index.names[node.id]?.has(holdShort.name))
        goals.set(node.id, {
          stop: node.position,
          setbackM: ESTIMATED_TAXIWAY_HOLD_M,
          estimated: true,
        });
    return goals.size > 0
      ? ok({ kind: 'holdShort', label, goals, approach: false })
      : err({ kind: 'limitNotFound', label });
  }
  if (!destination) return err({ kind: 'limitNotFound', label: 'clearance limit' });
  switch (destination.kind) {
    case 'runway':
      return runwayHold(destination.runway, `HOLDING POINT RWY ${destination.runway}`);
    case 'holdingPoint': {
      const name = normalizeTaxiwayName(destination.name);
      const label = `HOLDING POINT ${destination.name}`;
      if (destination.runway !== null) {
        const held = runwayHold(destination.runway, label, name);
        if (held.ok) return ok({ ...held.value, kind: 'holdingPoint' });
      }
      for (const hold of airport.holdingPoints) {
        if (normalizeTaxiwayName(hold.name ?? '') !== name) continue;
        const node = nearestNode(graph, hold.position, HOLDING_POINT_SNAP_M, (n) => {
          return (index.names[n]?.size ?? 0) > 0;
        });
        if (node !== null) goals.set(node, { stop: hold.position, setbackM: 0, estimated: false });
      }
      return goals.size > 0
        ? ok({ kind: 'holdingPoint', label, goals, approach: true })
        : err({ kind: 'limitNotFound', label });
    }
    case 'stand': {
      const label = `STAND ${destination.name}`;
      const stand = airport.stands.find(
        (s) => normalizeTaxiwayName(s.name ?? '') === normalizeTaxiwayName(destination.name),
      );
      const node = stand
        ? nearestNode(
            graph,
            stand.position,
            STAND_SNAP_M,
            (n) => (index.runways[n]?.size ?? 0) === 0,
          )
        : null;
      if (!stand || node === null) return err({ kind: 'limitNotFound', label });
      goals.set(node, { stop: stand.position, setbackM: 0, estimated: false });
      return ok({ kind: 'stand', label, goals, approach: true });
    }
  }
}

interface Start {
  readonly edge: number;
  readonly point: GeoPoint;
  /** Distance from the snapped point to the edge's `from` and `to` nodes. */
  readonly toFrom: number;
  readonly toTo: number;
  /** Distance from the aircraft to the snapped point. */
  readonly distance: number;
}

function snapStart(graph: TaxiGraph, from: GeoPoint): Start | null {
  const projection = projectionAt(from);
  const here = projection.toPlane(from);
  let best: (Start & { distance: number }) | null = null;
  graph.edges.forEach((edge, index) => {
    if (edge.kind === 'runway') return;
    const a = graph.nodes[edge.from];
    const b = graph.nodes[edge.to];
    if (!a || !b) return;
    const hit = projectOnSegment(
      here,
      projection.toPlane(a.position),
      projection.toPlane(b.position),
    );
    if (hit.distance > START_RADIUS_M || (best && hit.distance >= best.distance)) return;
    best = {
      edge: index,
      point: {
        lat: a.position.lat + (b.position.lat - a.position.lat) * hit.t,
        lon: a.position.lon + (b.position.lon - a.position.lon) * hit.t,
      },
      toFrom: hit.t * edge.lengthM,
      toTo: (1 - hit.t) * edge.lengthM,
      distance: hit.distance,
    };
  });
  return best;
}

/** How far along unnamed links the start looks for the taxiways on either side of it. */
const START_LINK_SEARCH_M = 600;

/** Named taxiways reached from `node` over unnamed links only, never taking `skipEdge`. */
function namesAcrossLinks(
  graph: TaxiGraph,
  index: NodeIndex,
  node: number,
  skipEdge: number,
): ReadonlySet<string> {
  const names = new Set<string>();
  const reached = new Map<number, number>([[node, 0]]);
  const queue = [node];
  for (let current = queue.shift(); current !== undefined; current = queue.shift()) {
    for (const name of index.names[current] ?? []) names.add(name);
    const at = reached.get(current) ?? 0;
    for (const edgeIndex of graph.adjacency[current] ?? []) {
      const edge = graph.edges[edgeIndex];
      if (!edge || edgeIndex === skipEdge || edge.kind === 'runway' || edge.name !== null) continue;
      const other = edge.from === current ? edge.to : edge.from;
      const length = at + edge.lengthM;
      if (length > START_LINK_SEARCH_M || length >= (reached.get(other) ?? Infinity)) continue;
      reached.set(other, length);
      queue.push(other);
    }
  }
  return names;
}

/**
 * The step of the clearance the aircraft is already on, so taxiways it has passed are not
 * taxied back to: on a cleared taxiway, that taxiway; on an unnamed link between two consecutive
 * cleared taxiways (one on each side only), the first of them. Otherwise -1, before the first.
 */
function startPhaseOf(
  graph: TaxiGraph,
  index: NodeIndex,
  start: Start,
  startName: string | null,
  via: readonly string[],
): number {
  if (startName !== null) return via.indexOf(startName);
  const edge = graph.edges[start.edge];
  if (!edge) return -1;
  const ahead = namesAcrossLinks(graph, index, edge.from, start.edge);
  const behind = namesAcrossLinks(graph, index, edge.to, start.edge);
  const only = (name: string, side: ReadonlySet<string>, other: ReadonlySet<string>) =>
    side.has(name) && !other.has(name);
  for (let k = 0; k + 1 < via.length; k += 1) {
    const here = via[k] ?? '';
    const next = via[k + 1] ?? '';
    if (
      (only(here, ahead, behind) && only(next, behind, ahead)) ||
      (only(here, behind, ahead) && only(next, ahead, behind))
    )
      return k;
  }
  return -1;
}

/** Minimal binary heap of [cost, state]. */
class Queue {
  private readonly heap: [number, number][] = [];
  get size(): number {
    return this.heap.length;
  }
  push(cost: number, state: number): void {
    const heap = this.heap;
    heap.push([cost, state]);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const p = heap[parent];
      const c = heap[i];
      if (!p || !c || p[0] <= c[0]) break;
      heap[parent] = c;
      heap[i] = p;
      i = parent;
    }
  }
  pop(): [number, number] | undefined {
    const heap = this.heap;
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if ((heap[l]?.[0] ?? Infinity) < (heap[m]?.[0] ?? Infinity)) m = l;
        if ((heap[r]?.[0] ?? Infinity) < (heap[m]?.[0] ?? Infinity)) m = r;
        if (m === i) break;
        const a = heap[i];
        const b = heap[m];
        if (!a || !b) break;
        heap[i] = b;
        heap[m] = a;
        i = m;
      }
    }
    return top;
  }
}

function cutBack(path: GeoPoint[], names: (string | null)[], cutM: number): void {
  let remaining = cutM;
  while (path.length > 1 && remaining > 0) {
    const end = path[path.length - 1];
    const before = path[path.length - 2];
    if (!end || !before) break;
    const segment = distanceBetween(before, end);
    if (segment > remaining) {
      const f = 1 - remaining / segment;
      path[path.length - 1] = {
        lat: before.lat + (end.lat - before.lat) * f,
        lon: before.lon + (end.lon - before.lon) * f,
      };
      return;
    }
    path.pop();
    names.pop();
    remaining -= segment;
  }
}

export function resolveTaxiRoute(
  airport: Airport,
  graph: TaxiGraph,
  instruction: TaxiInstruction,
  from: GeoPoint,
): Result<TaxiRoute, TaxiRouteError> {
  const index = indexNodes(graph);
  const known = new Set(index.names.flatMap((names) => [...names]));
  const unknown = instruction.via.find((name) => !known.has(name));
  if (unknown !== undefined) return err({ kind: 'unknownTaxiway', name: unknown });

  const limit = findLimit(airport, graph, index, instruction);
  if (!limit.ok) return limit;
  const start = snapStart(graph, from);
  if (!start) return err({ kind: 'startTooFar' });

  const via = instruction.via;
  const n = via.length;
  const phases = n + 2; // -1 (before the first taxiway) … n (approach to a stand)
  const stateOf = (node: number, phase: number) => node * phases + phase + 1;
  const dist = new Float64Array(graph.nodes.length * phases).fill(Infinity);
  const prev = new Int32Array(dist.length).fill(-1);
  const prevEdge = new Int32Array(dist.length).fill(-1);

  const startEdge = graph.edges[start.edge];
  if (!startEdge) return err({ kind: 'startTooFar' });
  const startName = startEdge.name === null ? null : normalizeTaxiwayName(startEdge.name);
  // Taxiways of the clearance the aircraft has already passed are skipped, not taxied back to.
  const startPhase = startPhaseOf(graph, index, start, startName, via);
  const queue = new Queue();
  for (const [node, cost] of [
    [startEdge.from, start.toFrom],
    [startEdge.to, start.toTo],
  ] as const) {
    const state = stateOf(node, startPhase);
    if (cost < (dist[state] ?? Infinity)) {
      dist[state] = cost;
      queue.push(cost, state);
    }
  }

  const transitions = (phase: number, edge: TaxiEdge): [number, number][] => {
    if (edge.kind === 'runway') return [];
    const name = edge.name === null ? null : normalizeTaxiwayName(edge.name);
    const next: [number, number][] = [];
    if (phase >= 0 && phase < n && name === via[phase]) next.push([phase, 1]);
    if (phase + 1 < n && name !== null && name === via[phase + 1]) next.push([phase + 1, 1]);
    if (phase === -1) {
      // Before the first cleared taxiway the aircraft is still on the apron: apron taxilanes and
      // links are not part of an ATC clearance, so any taxiway may lead to it, preferring the
      // aircraft's own taxiway, taxilanes and unnamed links.
      const onApron = edge.kind === 'taxilane' || name === null || name === startName;
      next.push([-1, onApron ? 1 : APPROACH_PENALTY]);
    } else if (name === null && phase < n) next.push([phase, UNNAMED_PENALTY]);
    if (limit.value.approach && phase >= n - 1) next.push([n, APPROACH_PENALTY]);
    return next;
  };

  // Entering a runway without a crossing clearance costs as much as a long detour, so the route
  // crosses an uncleared runway only when there is no other way (and then says so).
  const unclearedCost = new Map<number, number>();
  const unclearedCrossingCost = (node: number): number => {
    const known = unclearedCost.get(node);
    if (known !== undefined) return known;
    let cost = 0;
    for (const runway of index.runways[node] ?? [])
      if (!runwayCleared(runway, airport.runways, instruction.crossings))
        cost = UNCLEARED_CROSSING_COST_M;
    unclearedCost.set(node, cost);
    return cost;
  };

  let goalState = -1;
  while (queue.size > 0) {
    const item = queue.pop();
    if (!item) break;
    const [cost, state] = item;
    if (cost > (dist[state] ?? Infinity)) continue;
    const node = Math.floor(state / phases);
    const phase = (state % phases) - 1;
    if (limit.value.goals.has(node) && (phase === n - 1 || (limit.value.approach && phase === n))) {
      goalState = state;
      break;
    }
    for (const edgeIndex of graph.adjacency[node] ?? []) {
      const edge = graph.edges[edgeIndex];
      if (!edge) continue;
      const other = edge.from === node ? edge.to : edge.from;
      const crossing = unclearedCrossingCost(other);
      for (const [nextPhase, penalty] of transitions(phase, edge)) {
        const nextState = stateOf(other, nextPhase);
        const nextCost = cost + edge.lengthM * penalty + crossing;
        if (nextCost < (dist[nextState] ?? Infinity)) {
          dist[nextState] = nextCost;
          prev[nextState] = state;
          prevEdge[nextState] = edgeIndex;
          queue.push(nextCost, nextState);
        }
      }
    }
  }
  if (goalState < 0) return err({ kind: 'noRoute' });

  // Walk back to the start, then lay the route out from the aircraft forwards.
  const nodes: number[] = [];
  const edges: number[] = [];
  for (let s = goalState; s >= 0; s = prev[s] ?? -1) {
    nodes.unshift(Math.floor(s / phases));
    const e = prevEdge[s] ?? -1;
    if (e >= 0) edges.unshift(e);
  }
  // From a stand, the network can be some way off: the route then starts at the aircraft, with
  // a link to the network, so the aircraft is on its route from the first moment.
  const linked = start.distance > START_LINK_M;
  const path: GeoPoint[] = linked ? [from, start.point] : [start.point];
  const names: (string | null)[] = linked ? [null] : [];
  const crossingsAt: { runway: string; position: GeoPoint; pathIndex: number }[] = [];
  nodes.forEach((node, i) => {
    const position = graph.nodes[node]?.position;
    if (!position) return;
    path.push(position);
    const edge = i === 0 ? startEdge : graph.edges[edges[i - 1] ?? -1];
    names.push(edge?.name ?? null);
    for (const runway of index.runways[node] ?? [])
      if (crossingsAt.at(-1)?.runway !== runway)
        crossingsAt.push({ runway, position, pathIndex: path.length - 1 });
  });

  const goalNode = nodes.at(-1) ?? -1;
  const goal = limit.value.goals.get(goalNode);
  if (goal && goal.setbackM > 0) cutBack(path, names, goal.setbackM);
  // End exactly at the holding point or stand, which may sit a little off the network node.
  const end = path.at(-1);
  if (goal && !goal.estimated && end && distanceBetween(end, goal.stop) > 1) {
    path.push(goal.stop);
    names.push(limit.value.kind === 'stand' ? null : (names.at(-1) ?? null));
  }

  // Legs and distances along the final path.
  const legs: TaxiLeg[] = [];
  const along: number[] = [0];
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    const length = a && b ? distanceBetween(a, b) : 0;
    along.push((along[i - 1] ?? 0) + length);
    const name = names[i - 1] ?? null;
    const last = legs.at(-1);
    if (last?.name === name) legs[legs.length - 1] = { name, lengthM: last.lengthM + length };
    else if (length > 0) legs.push({ name, lengthM: length });
  }
  const lengthM = along.at(-1) ?? 0;

  const runwayCrossings: TaxiRunwayCrossing[] = crossingsAt
    .filter((c) => c.pathIndex < path.length && (along[c.pathIndex] ?? Infinity) < lengthM - 0.5)
    .map((c) => ({
      runway: c.runway,
      position: c.position,
      alongM: Math.round(along[c.pathIndex] ?? 0),
      cleared: runwayCleared(c.runway, airport.runways, instruction.crossings),
    }));

  const warnings: string[] = [];
  for (const crossing of runwayCrossings)
    if (!crossing.cleared)
      warnings.push(`Route crosses runway ${crossing.runway}: crossing clearance required.`);
  if (goal?.estimated)
    warnings.push(
      `${limit.value.label}: no holding point in the airport data, position estimated.`,
    );

  return ok({
    instruction,
    readback: formatTaxiInstruction(instruction),
    path,
    legs: legs.map((l) => ({ name: l.name, lengthM: Math.round(l.lengthM) })),
    lengthM: Math.round(lengthM),
    limit: {
      kind: limit.value.kind,
      label: limit.value.label,
      position: goal?.estimated ? (path.at(-1) ?? start.point) : (goal?.stop ?? start.point),
      estimated: goal?.estimated ?? false,
    },
    runwayCrossings,
    warnings,
  });
}

/** Pilot-readable explanation of a resolution failure. */
export function describeTaxiRouteError(error: TaxiRouteError): string {
  switch (error.kind) {
    case 'unknownTaxiway':
      return `Taxiway ${error.name} is not in the airport data.`;
    case 'startTooFar':
      return 'The aircraft is not on the taxiway network of this airport.';
    case 'limitNotFound':
      return `Cannot find ${error.label} on the cleared route.`;
    case 'noRoute':
      return 'No route follows these taxiways in this order.';
  }
}
