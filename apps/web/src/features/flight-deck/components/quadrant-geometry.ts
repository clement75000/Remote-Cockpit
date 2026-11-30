import { leverFraction } from '../models/flight-controls';

/**
 * The pedestal drawing's layout, in drawing units (the SVG scales to the card): the pitch trim
 * wheels and their scales on the outside, the quadrant's drum between them, the two lever slots
 * in the drum with the detents printed outboard and the lever angle scale between them.
 */
export const W = 380;
export const H = 560;
/** The lever track runs from TOGA at PAD to MAX REV at H - PAD. */
export const PAD = 30;
export const LEVER_X = { 1: 146, 2: W - 146 } as const;
export const DRUM = { left: 72, right: W - 72 } as const;
/** Each trim wheel: its centre line and the half length of the rim seen from above. */
export const WHEEL = { left: 20, right: W - 20, width: 34, top: 12, bottom: H - 12 } as const;
/** The trim scale beside each wheel, between the wheel and the drum. */
export const TRIM_SCALE = {
  left: { inner: 70, outer: 40 },
  right: { inner: W - 70, outer: W - 40 },
};

export const yOf = (angle: number): number => PAD + leverFraction(angle) * (H - 2 * PAD);

export const svgOf = (element: SVGElement): SVGSVGElement | null =>
  element instanceof SVGSVGElement ? element : element.ownerSVGElement;

/** The drawing's y under a screen y: through the screen transform, as the drawing may be letterboxed. */
export function drawingY(svg: SVGSVGElement | null, clientY: number): number | null {
  // Not implemented everywhere (e.g. jsdom).
  const ctm = svg && 'getScreenCTM' in svg ? svg.getScreenCTM() : null;
  if (ctm) return new DOMPoint(0, clientY).matrixTransform(ctm.inverse()).y;
  const box = svg?.getBoundingClientRect();
  if (!box || box.height === 0) return null;
  return ((clientY - box.top) / box.height) * H;
}

/** Keeps the pointer on an element while dragging (not available everywhere, e.g. jsdom). */
export function capture(element: Element | null, pointerId: number): void {
  try {
    element?.setPointerCapture(pointerId);
  } catch {
    // Without capture the drag still works while the finger stays on the element.
  }
}
