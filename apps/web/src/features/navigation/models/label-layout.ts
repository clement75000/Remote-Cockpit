import type { ScreenPoint } from './ownship-overlay';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A label to place beside a point; `clear` keeps it off the symbol drawn there. */
export interface LabelRequest<T> {
  readonly item: T;
  readonly at: ScreenPoint;
  readonly width: number;
  readonly height: number;
  readonly clear: number;
  /** Preferred under the point, e.g. where a pole stands on it. */
  readonly below?: boolean;
}

export const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Above the point, else beside it, else below it; or the other way round. */
function candidates({ at, width, height, clear, below }: LabelRequest<unknown>): Box[] {
  const box = (x: number, y: number): Box => ({ x, y, width, height });
  const left = at.x - width / 2;
  const top = at.y - height / 2;
  const over = box(left, at.y - clear - height);
  const under = box(left, at.y + clear);
  const beside = [box(at.x + clear, top), box(at.x - clear - width, top)];
  return below ? [under, ...beside, over] : [over, ...beside, under];
}

/**
 * Places labels in order of importance: each one takes the first free spot around its point, or is
 * left out rather than drawn over another label, an obstacle, or the edge of the map.
 */
export function placeLabels<T>(
  requests: readonly LabelRequest<T>[],
  obstacles: readonly Box[],
  map: { readonly width: number; readonly height: number },
): { readonly item: T; readonly box: Box }[] {
  const used = [...obstacles];
  const free = (b: Box): boolean =>
    b.x >= 0 &&
    b.y >= 0 &&
    b.x + b.width <= map.width &&
    b.y + b.height <= map.height &&
    !used.some((o) => overlaps(b, o));
  return requests.flatMap((request) => {
    const box = candidates(request).find(free);
    if (!box) return [];
    used.push(box);
    return [{ item: request.item, box }];
  });
}
