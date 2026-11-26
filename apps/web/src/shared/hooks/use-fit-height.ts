import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Below this the keys get too small to hit: the page scrolls instead. */
export const MIN_FIT_SCALE = 0.7;

/** The nearest ancestor that scrolls vertically (the shell's page region), if any. */
function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/**
 * The next zoom for a page that should fit its scroll region without a vertical scrollbar:
 * `visual` is the page's on-screen height at `scale`, `overflow` how far the region overflows.
 * Returns 1 when the page fits unscaled or cannot fit even at {@link MIN_FIT_SCALE}.
 */
export function nextFitScale(scale: number, visual: number, overflow: number): number {
  if (visual <= 0) return scale;
  const target = (scale * (visual - overflow)) / visual;
  if (target >= 1) return 1;
  if (target < MIN_FIT_SCALE) return scale > MIN_FIT_SCALE ? MIN_FIT_SCALE : 1;
  return Math.floor(target * 100) / 100;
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
 * Zooms a page down (never below {@link MIN_FIT_SCALE}) so it fits its scroll region on short
 * screens such as a 14" laptop at 125 % scaling. Where it can't fit, it keeps its size and scrolls.
 */
export function useFitHeight<T extends HTMLElement>(): {
  readonly ref: RefObject<T | null>;
  readonly scale: number;
} {
  const ref = useRef<T>(null);
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);

  useLayoutEffect(() => {
    const element = ref.current;
    const region = element ? scrollParent(element) : null;
    if (!element || !region || typeof ResizeObserver === 'undefined') return undefined;
    // A failed fit at the minimum is not retried until the region itself changes size.
    let gaveUp = false;
    // At the minimum, a page may have switched to a shorter layout (its container queries see the
    // zoomed, wider page): it grows back into the room left, once per region size.
    let grewFromMin = false;
    let regionSize = '';
    const measure = () => {
      // offsetWidth includes the scrollbar: it appearing or going is not a resize (else a loop).
      const size = `${String(region.offsetWidth)}x${String(region.offsetHeight)}`;
      if (size !== regionSize) {
        regionSize = size;
        gaveUp = false;
        grewFromMin = false;
        if (scaleRef.current !== 1) {
          scaleRef.current = 1;
          setScale(1);
          return;
        }
      }
      if (gaveUp) return;
      const current = scaleRef.current;
      const box = element.getBoundingClientRect();
      const top = region.getBoundingClientRect().top + region.clientTop - region.scrollTop;
      const overflow = regionOverflow(region.scrollHeight, region.clientHeight, box.bottom - top);
      const next = nextFitScale(current, box.height, overflow);
      if (next === 1 && current === MIN_FIT_SCALE && overflow > 0) gaveUp = true;
      // Between resizes the scale only goes down, except once from the minimum: zoom changes the
      // layout width, and the overhead's container queries would otherwise bounce between layouts.
      if (next > current && current !== MIN_FIT_SCALE) return;
      if (next > current && overflow <= 0) {
        if (grewFromMin) return;
        grewFromMin = true;
      }
      if (Math.abs(next - current) < 0.01) return;
      scaleRef.current = next;
      setScale(next);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    observer.observe(element);
    measure();
    return () => {
      observer.disconnect();
    };
  }, []);

  return { ref, scale };
}
