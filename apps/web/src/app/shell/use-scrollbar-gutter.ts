import { useLayoutEffect, type RefObject } from 'react';

/** The CSS variable holding the page region's scrollbar gutter width (0px for overlay scrollbars). */
export const SCROLLBAR_GUTTER_VAR = '--rc-scrollbar-gutter';

/**
 * Publishes the width of `region`'s scrollbar gutter on `host` as {@link SCROLLBAR_GUTTER_VAR}, so
 * rows outside the scroll region (the page keys) can end on the same right edge as the cards in
 * it. The region reserves its gutter (`scrollbar-gutter: stable`), so the width only changes with
 * the device's scrollbar style, never with the page's height: the keys don't move between pages.
 */
export function useScrollbarGutter(
  host: RefObject<HTMLElement | null>,
  region: RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    const target = host.current;
    const scroller = region.current;
    if (!target || !scroller) return undefined;
    const measure = () => {
      const style = getComputedStyle(scroller);
      const borders = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
      const gutter = Math.max(0, scroller.offsetWidth - scroller.clientWidth - (borders || 0));
      target.style.setProperty(SCROLLBAR_GUTTER_VAR, `${String(gutter)}px`);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => {
      observer.disconnect();
    };
  }, [host, region]);
}
