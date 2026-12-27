/** A 2D canvas over the map's WebGL canvas, under its controls; clicks pass through. */
export interface OverlayCanvas {
  /** Cleared and scaled to CSS pixels; `null` where the browser has no 2D canvas. */
  begin(): CanvasRenderingContext2D | null;
  remove(): void;
}

/** `parent` is the map's container, which has the map's size. */
export function createOverlayCanvas(parent: HTMLElement, testId: string): OverlayCanvas {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.testid = testId;
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  });
  // Over the map canvas, under MapLibre's controls (attribution) when they are there.
  parent.insertBefore(canvas, parent.querySelector('.maplibregl-control-container'));
  const ctx = canvas.getContext('2d');

  const fitToParent = (): number => {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(parent.clientWidth * ratio);
    const height = Math.round(parent.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return ratio;
  };

  return {
    begin() {
      if (!ctx) return null;
      const ratio = fitToParent();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      return ctx;
    },
    remove() {
      canvas.remove();
    },
  };
}
