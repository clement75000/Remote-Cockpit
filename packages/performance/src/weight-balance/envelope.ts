import type { CgEnvelope, WeightCg } from './definition';

/** How close to an edge counts as on it: 0.001 %MAC, 0.1 kg. */
const CG_EPSILON = 1e-3;
const WEIGHT_EPSILON = 0.1;

function onSegment(point: WeightCg, a: WeightCg, b: WeightCg): boolean {
  const minCg = Math.min(a.cg, b.cg) - CG_EPSILON;
  const maxCg = Math.max(a.cg, b.cg) + CG_EPSILON;
  const minW = Math.min(a.weight, b.weight) - WEIGHT_EPSILON;
  const maxW = Math.max(a.weight, b.weight) + WEIGHT_EPSILON;
  if (point.cg < minCg || point.cg > maxCg || point.weight < minW || point.weight > maxW)
    return false;
  if (Math.abs(b.weight - a.weight) < WEIGHT_EPSILON) return true; // horizontal edge
  // CG of the edge at the point's weight.
  const cg = a.cg + ((point.weight - a.weight) / (b.weight - a.weight)) * (b.cg - a.cg);
  return Math.abs(cg - point.cg) <= CG_EPSILON;
}

/**
 * Whether a load condition lies within a CG envelope (pure point-in-polygon, ray casting). A point
 * on an edge is within: a limit is reached, not exceeded.
 */
export function isWithinEnvelope(envelope: CgEnvelope, point: WeightCg): boolean {
  let inside = false;
  for (let i = 0, j = envelope.length - 1; i < envelope.length; j = i++) {
    const a = envelope[i];
    const b = envelope[j];
    if (!a || !b) continue;
    if (onSegment(point, a, b)) return true;
    const crosses = a.weight > point.weight !== b.weight > point.weight;
    if (
      crosses &&
      point.cg < ((b.cg - a.cg) * (point.weight - a.weight)) / (b.weight - a.weight) + a.cg
    )
      inside = !inside;
  }
  return inside;
}

/**
 * Forward and aft CG limits of the envelope at a weight, or `null` when the weight is outside
 * the envelope's weight range. Envelopes are convex in CG at any weight, so the limits are the
 * smallest and largest CG of the edges crossing that weight.
 */
export function cgLimitsAt(
  envelope: CgEnvelope,
  weight: number,
): { readonly forward: number; readonly aft: number } | null {
  const crossings: number[] = [];
  for (let i = 0, j = envelope.length - 1; i < envelope.length; j = i++) {
    const a = envelope[i];
    const b = envelope[j];
    if (!a || !b) continue;
    const low = Math.min(a.weight, b.weight);
    const high = Math.max(a.weight, b.weight);
    if (weight < low || weight > high) continue;
    if (high === low) crossings.push(a.cg, b.cg);
    else crossings.push(a.cg + ((weight - a.weight) / (b.weight - a.weight)) * (b.cg - a.cg));
  }
  if (crossings.length === 0) return null;
  return { forward: Math.min(...crossings), aft: Math.max(...crossings) };
}
