import { useLayoutEffect, useRef, type RefObject } from 'react';
import {
  clearEdgeSpot,
  EDGE_BAND,
  EDGE_FASTENER_SPOTS,
  EDGE_FASTENERS_ATTRIBUTE,
  edgeFasteners,
  edgeFastenerX,
  idealEdgeSpot,
  type EdgeSpan,
} from '@remote-cockpit/ui';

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

const DRAWN = new Set(['BUTTON', 'INPUT', 'SELECT', 'IMG', 'CANVAS', 'svg']);

/**
 * Whether an element puts anything on the paint (a control, a legend, a box or a line): the grid
 * cells and wrappers that only lay things out are bare paint a fastener may sit on.
 */
function paints(el: Element): boolean {
  if (DRAWN.has(el.tagName)) return true;
  // Inside a drawing, the drawing itself stands for its parts.
  if (el.parentElement?.closest('svg')) return false;
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) return true;
  }
  const style = getComputedStyle(el);
  return (
    !/^rgba\(.*,\s*0\)$|^transparent$/.test(style.backgroundColor) ||
    style.backgroundImage !== 'none' ||
    style.boxShadow !== 'none' ||
    ['top', 'right', 'bottom', 'left'].some(
      (side) => style.getPropertyValue(`border-${side}-width`) !== '0px',
    )
  );
}

/**
 * What a panel shows along its top and bottom edges (legends, controls), as spans in its padding
 * box's CSS pixels. Wrappers wider or taller than half the panel are rows and columns, not things
 * printed on it; a panel inside the panel holds its own.
 */
function edgeSpans(panel: HTMLElement): { top: EdgeSpan[]; bottom: EdgeSpan[] } {
  const box = panel.getBoundingClientRect();
  // The page's fit zoom scales client rects but not offsets: back to the panel's own pixels.
  const scale = panel.offsetWidth > 0 ? box.width / panel.offsetWidth : 1;
  const left = box.left + panel.clientLeft * scale;
  const top = box.top + panel.clientTop * scale;
  const height = panel.clientHeight;
  const spans: { top: EdgeSpan[]; bottom: EdgeSpan[] } = { top: [], bottom: [] };
  for (const el of panel.querySelectorAll('*')) {
    if (el.parentElement?.closest(PANEL_SELECTOR) !== panel || !paints(el)) continue;
    const r = el.getBoundingClientRect();
    const w = r.width / scale;
    const h = r.height / scale;
    if (w === 0 || h === 0 || w > panel.clientWidth / 2 || h > height / 2) continue;
    const span = { left: (r.left - left) / scale, right: (r.right - left) / scale };
    const y0 = (r.top - top) / scale;
    const y1 = y0 + h;
    if (y0 < EDGE_BAND.to && y1 > EDGE_BAND.from) spans.top.push(span);
    if (y0 < height - EDGE_BAND.from && y1 > height - EDGE_BAND.to) spans.bottom.push(span);
  }
  return spans;
}

/** Holds a long panel along its edges, each fastener on bare paint near where it belongs. */
function fasten(panel: HTMLElement): void {
  const count = edgeFasteners(panel.offsetWidth);
  if (count === 2) panel.removeAttribute(EDGE_FASTENERS_ATTRIBUTE);
  else panel.setAttribute(EDGE_FASTENERS_ATTRIBUTE, String(count));
  const spots = EDGE_FASTENER_SPOTS[count];
  if (spots.length === 0) return;
  const spans = edgeSpans(panel);
  const width = panel.clientWidth;
  for (const { spot, edge, along } of spots) {
    const x = clearEdgeSpot(idealEdgeSpot(width, along), width, spans[edge]);
    panel.style.setProperty(edgeFastenerX(spot), `${String(x)}px`);
  }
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
        fasten(panel);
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
