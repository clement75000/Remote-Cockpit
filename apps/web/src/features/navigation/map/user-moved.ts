import type { Map as MapLibreMap } from 'maplibre-gl';

/** Movement that counts as a deliberate pan rather than a tap. */
const DRAG_THRESHOLD_PX = 6;

/**
 * Reports that the pilot panned or rotated the map; returns the function that stops listening.
 *
 * The drag is detected at pointer level: the follow loop's per-frame jumpTo would otherwise cancel
 * MapLibre's drag gesture before 'dragstart' is ever emitted.
 */
export function detectUserMoves(
  map: Pick<MapLibreMap, 'on' | 'getCanvasContainer'>,
  onUserMoved: () => void,
): () => void {
  const canvas = map.getCanvasContainer();
  let pressedAt: { x: number; y: number } | null = null;
  const onPointerDown = (event: PointerEvent) => {
    pressedAt = { x: event.clientX, y: event.clientY };
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!pressedAt) return;
    if (Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) < DRAG_THRESHOLD_PX)
      return;
    pressedAt = null;
    onUserMoved();
  };
  const onPointerUp = () => {
    pressedAt = null;
  };
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  map.on('rotatestart', (event) => {
    if (event.originalEvent) onUserMoved();
  });
  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
  };
}
