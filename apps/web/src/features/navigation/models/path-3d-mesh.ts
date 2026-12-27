import type { MercatorPoint } from './mercator';
import type { PathSection, PathVertex } from './path-3d';

/**
 * Triangles of the 3D vertical path for WebGL (pure): the ribbon, a strip as wide as a road lying
 * along the path, and the curtain that hangs from it to the ground.
 *
 * Positions are relative to the route's first vertex: a 32-bit float has too few digits for a
 * position on the whole world, and the path would shake when zoomed in.
 */
export interface PathMesh {
  readonly origin: MercatorPoint;
  /** Westernmost and easternmost x of the path, to pick the copies of the world it shows in. */
  readonly spanX: readonly [number, number];
  readonly curtain: Float32Array<ArrayBuffer>;
  readonly ribbon: Float32Array<ArrayBuffer>;
}

/**
 * One vertex: x, y, altitude in metres; sideways direction x, y (zero on the curtain); and the
 * edge coordinate: -1 to 1 across the ribbon, 0 (ground) to 1 (path) up the curtain.
 */
export const FLOATS_PER_VERTEX = 6;

/** Longest corner of the ribbon at a bend, in half widths: a sharp turn would make a spike. */
const MAX_MITER = 2;

const EMPTY: PathMesh = {
  origin: { x: 0, y: 0 },
  spanX: [0, 0],
  curtain: new Float32Array(),
  ribbon: new Float32Array(),
};

/** Unit vector to the right of travel from `a` to `b`. */
function rightOf(a: MercatorPoint, b: MercatorPoint): MercatorPoint {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  return { x: -dy / length, y: dx / length };
}

/** Sideways direction at each vertex; at a bend, the mitre that keeps the ribbon's width. */
function sideways(section: PathSection): MercatorPoint[] {
  const rights = section.slice(1).map((b, i) => rightOf(section[i] ?? b, b));
  return section.map((_, i) => {
    const before = rights[i - 1] ?? rights[i];
    const after = rights[i] ?? before;
    if (!before || !after) return { x: 0, y: 0 };
    const x = before.x + after.x;
    const y = before.y + after.y;
    // |sum| is twice the cosine of half the turn; the mitre is one over that cosine.
    const scale = 2 / Math.max(4 / MAX_MITER ** 2, x * x + y * y);
    return { x: x * scale, y: y * scale };
  });
}

/** Without the vertices that stand on the previous one: they have no direction. */
const distinct = (section: PathSection): PathSection =>
  section.filter((v, i) => {
    const previous = section[i - 1];
    return previous?.x !== v.x || previous.y !== v.y;
  });

/** Two triangles between each pair of neighbours of two parallel rows of vertices. */
function quads(left: readonly number[][], right: readonly number[][]): number[] {
  const out: number[] = [];
  for (let i = 1; i < left.length; i += 1) {
    const [a, b, c, d] = [left[i - 1], right[i - 1], left[i], right[i]];
    if (a && b && c && d) out.push(...a, ...b, ...c, ...c, ...b, ...d);
  }
  return out;
}

export function pathMesh(all: readonly PathSection[]): PathMesh {
  const sections = all.map(distinct).filter((section) => section.length > 1);
  const origin = sections[0]?.[0];
  if (!origin) return EMPTY;
  const xs = sections.flatMap((section) => section.map((v) => v.x));
  const local = (v: PathVertex) => [v.x - origin.x, v.y - origin.y] as const;
  const curtain: number[] = [];
  const ribbon: number[] = [];
  for (const section of sections) {
    const side = sideways(section);
    curtain.push(
      ...quads(
        section.map((v) => [...local(v), 0, 0, 0, 0]),
        section.map((v) => [...local(v), v.altitude, 0, 0, 1]),
      ),
    );
    const edge = (sign: number) =>
      section.map((v, i) => [
        ...local(v),
        v.altitude,
        sign * (side[i]?.x ?? 0),
        sign * (side[i]?.y ?? 0),
        sign,
      ]);
    ribbon.push(...quads(edge(-1), edge(1)));
  }
  return {
    origin: { x: origin.x, y: origin.y },
    spanX: [xs.reduce((a, b) => Math.min(a, b)), xs.reduce((a, b) => Math.max(a, b))],
    curtain: new Float32Array(curtain),
    ribbon: new Float32Array(ribbon),
  };
}
