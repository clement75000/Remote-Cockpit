import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Below this the keys get too small to hit: the page scrolls instead. */
export const MIN_FIT_SCALE = 0.7;

/**
 * A page that still overflows at {@link MIN_FIT_SCALE} keeps that zoom (and scrolls a little)
 * while the overflow is at most this share of the region; beyond it (a phone), zooming only
 * makes it smaller without saving the scroll, so it keeps full size.
 */
export const MAX_SCROLL_AT_MIN = 0.2;

/**
 * The height of the page's scroll region, in the page's own (zoomed) CSS pixels, published on the
 * page so a drawing that fills a stretched card (the thrust quadrant) never outgrows the screen.
 */
export const FIT_REGION_VAR = '--rc-fit-region';

/** The nearest ancestor that scrolls vertically (the shell's page region), if any. */
function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/**
 * How far the page overflows its region (negative: the room left under it). The region's own
 * overflow can't go below 0, so a page that fits is measured by where its bottom ends.
 */
export function regionOverflow(
  scrollHeight: number,
  clientHeight: number,
  pageBottom: number,
): number {
  const overflow = scrollHeight - clientHeight;
  return overflow > 0 ? overflow : Math.min(0, pageBottom - clientHeight);
}

/**
 * The zoom for a page, given `overflowAt(scale)`: how far the page overflows its region of
 * `regionHeight` at that zoom. The largest scale (in 1 % steps) at which it fits; the minimum
 * when it nearly fits there; else 1. Container queries see the zoomed (wider) page, so the
 * overflow is not monotonic in the scale: only scales actually measured to fit are returned.
 */
export function fitScale(overflowAt: (scale: number) => number, regionHeight: number): number {
  if (overflowAt(1) <= 0.5) return 1;
  const atMin = overflowAt(MIN_FIT_SCALE);
  if (atMin > 0.5) return atMin <= regionHeight * MAX_SCROLL_AT_MIN ? MIN_FIT_SCALE : 1;
  // Binary search in whole percent: `low` fits, `high` doesn't.
  let low = Math.round(MIN_FIT_SCALE * 100);
  let high = 100;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (overflowAt(mid / 100) <= 0.5) low = mid;
    else high = mid;
  }
  return low / 100;
}

/**
 * Zooms a page down (never below {@link MIN_FIT_SCALE}) so it fits its scroll region on short
 * screens such as a 14" laptop at 125 % scaling or a tablet under the browser's bars.
 *
 * The zoom is tried and measured synchronously on the element (forced layouts, inside the
 * layout effect or the ResizeObserver callback, both before paint), so only the final zoom is
 * ever painted: settling over several frames made the page visibly shake on load.
 */
export function useFitHeight<T extends HTMLElement>(): {
  readonly ref: RefObject<T | null>;
  readonly scale: number;
} {
  const ref = useRef<T>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const element = ref.current;
    const region = element ? scrollParent(element) : null;
    if (!element || !region) return undefined;
    let applied = 1;
    const apply = (next: number) => {
      element.style.zoom = next === 1 ? '' : String(next);
      element.style.setProperty(FIT_REGION_VAR, `${String(region.clientHeight / next)}px`);
    };
    const overflowAt = (next: number) => {
      apply(next);
      const box = element.getBoundingClientRect();
      const top = region.getBoundingClientRect().top + region.clientTop - region.scrollTop;
      return regionOverflow(region.scrollHeight, region.clientHeight, box.bottom - top);
    };
    const measure = () => {
      const next = fitScale(overflowAt, region.clientHeight);
      apply(next);
      if (next !== applied) {
        applied = next;
        setScale(next);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    // Our own zoom resizes the element once more; measuring again then finds the same scale.
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return { ref, scale };
}
