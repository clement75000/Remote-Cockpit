import { useLayoutEffect, useRef, type RefObject } from 'react';
import { activeRowScrollTop } from '../models/flight-plan-markers';

/**
 * Brings the active leg's row into view once per plan when the legs list is shown, so the pilot
 * lands on the waypoint being flown rather than on the departure. It does not follow the
 * sequencing afterwards: the list must not jump while the pilot reads further down.
 */
export function useScrollToActiveLeg(
  container: RefObject<HTMLElement | null>,
  planId: string | null,
  activeLegIndex: number | null,
): void {
  const scrolledFor = useRef<string | null>(null);
  useLayoutEffect(() => {
    const box = container.current;
    if (!box || planId === null || activeLegIndex === null || scrolledFor.current === planId)
      return;
    const row = box.querySelector<HTMLElement>('tr[aria-current="step"]');
    if (!row) return;
    scrolledFor.current = planId;
    if (box.scrollHeight > box.clientHeight) {
      // The table scrolls in its own box (tablet, desktop).
      box.scrollTop = activeRowScrollTop({
        scrollTop: box.scrollTop,
        boxTop: box.getBoundingClientRect().top,
        rowTop: row.getBoundingClientRect().top,
        headerHeight: box.querySelector('thead')?.getBoundingClientRect().height ?? 0,
        previousRowHeight: row.previousElementSibling?.getBoundingClientRect().height ?? 0,
      });
    } else if ('scrollIntoView' in row) {
      // Phones: the whole plan is in the page's own scroll.
      row.scrollIntoView({ block: 'center' });
    }
  }, [container, planId, activeLegIndex]);
}
