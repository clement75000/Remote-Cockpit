import { useLayoutEffect, useRef, type RefObject } from 'react';
import { EDGE_FASTENERS_ATTRIBUTE, edgeFasteners } from '@remote-cockpit/ui';

/** The panels a frame lights: every card and surface drawn in a panel material. */
export const PANEL_SELECTOR = '[data-rc-panel]';

/**
 * A panel's padding box (where its background is drawn) from the frame's, in the panels' own
 * CSS pixels: the offsets up to the frame, which is their offset parent (it is positioned), so
 * the page's fit zoom, which scales both alike, does not enter into it.
 */
function offsetIn(panel: HTMLElement, frame: HTMLElement): { x: number; y: number } {
  let x = panel.clientLeft;
  let y = panel.clientTop;
  let node: HTMLElement | null = panel;
  while (node && node !== frame) {
    x += node.offsetLeft;
    y += node.offsetTop;
    const parent: Element | null = node.offsetParent;
    node = parent instanceof HTMLElement ? parent : null;
    if (node && node !== frame) {
      x += node.clientLeft;
      y += node.clientTop;
    }
  }
  return { x, y };
}

/**
 * One light across a whole frame of panels (the OVHD's flood): tells each panel where it sits in
 * the frame (`--rc-flood-x/y`) and how big the frame is (`--rc-flood-w/h`), so each draws its
 * share of the frame's light, and how many fasteners hold its long edges. Kept up to date as
 * panels resize, move, appear or go.
 */
export function usePanelFlood<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const frame = ref.current;
    if (!frame) return undefined;
    const panels = () => [...frame.querySelectorAll<HTMLElement>(PANEL_SELECTOR)];
    const place = () => {
      frame.style.setProperty('--rc-flood-w', `${String(frame.clientWidth)}px`);
      frame.style.setProperty('--rc-flood-h', `${String(frame.clientHeight)}px`);
      for (const panel of panels()) {
        const { x, y } = offsetIn(panel, frame);
        panel.style.setProperty('--rc-flood-x', `${String(-x)}px`);
        panel.style.setProperty('--rc-flood-y', `${String(-y)}px`);
        // A long panel is held along its edges too, as the overhead's long modules are.
        const count = edgeFasteners(panel.offsetWidth);
        if (count === 2) panel.removeAttribute(EDGE_FASTENERS_ATTRIBUTE);
        else panel.setAttribute(EDGE_FASTENERS_ATTRIBUTE, String(count));
      }
    };
    place();
    if (typeof ResizeObserver === 'undefined') return undefined;
    // A panel only moves when one of them, or the frame, changes size: watch them all.
    const resize = new ResizeObserver(place);
    let watched: HTMLElement[] = [];
    const watch = () => {
      const current = panels();
      if (current.length === watched.length && current.every((p, i) => p === watched[i])) return;
      watched = current;
      resize.disconnect();
      resize.observe(frame);
      for (const panel of current) resize.observe(panel);
    };
    watch();
    // Panels come and go with the page's group and the aircraft's capabilities.
    const mutations = new MutationObserver(watch);
    mutations.observe(frame, { childList: true, subtree: true });
    return () => {
      resize.disconnect();
      mutations.disconnect();
    };
  }, []);
  return ref;
}
