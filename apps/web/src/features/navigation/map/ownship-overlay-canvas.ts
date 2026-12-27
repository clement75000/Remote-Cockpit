import type { BuiltTheme } from '@remote-cockpit/ui';
import type { OverlayPicture } from '../models/ownship-overlay';
import { LABEL_PIXEL_RATIO, drawLabel } from './label-icon';
import { createOverlayCanvas } from './overlay-canvas';
import { OWNSHIP_ICON_SIZE, drawOwnshipIcon } from './ownship-icon';

/** Range rings: thin dashed neutral circles, a reference that never competes with the route. */
const RING_WIDTH_PX = 1.25;
const RING_DASH_PX = [4 * RING_WIDTH_PX, 3 * RING_WIDTH_PX];
const RING_OPACITY = 0.8;
const VECTOR_WIDTH_PX = 3;

export interface OwnshipOverlay {
  draw(picture: OverlayPicture, built: BuiltTheme): void;
  remove(): void;
}

/** ImageData (drawn at `ratio` × CSS size) → something `drawImage` can scale. */
function toCanvas(image: ImageData | null): HTMLCanvasElement | null {
  if (!image) return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d')?.putImageData(image, 0, 0);
  return canvas;
}

/** Draws the own-ship, its track vector and the range rings over the map (see `overlayPicture`). */
export function createOwnshipOverlay(parent: HTMLElement): OwnshipOverlay {
  const canvas = createOverlayCanvas(parent, 'ownship-overlay');
  // Icons and labels in theme colours, drawn once per theme (and per label text).
  const images = new Map<string, HTMLCanvasElement | null>();
  const image = (key: string, make: () => ImageData | null) => {
    if (!images.has(key)) images.set(key, toCanvas(make()));
    return images.get(key) ?? null;
  };

  return {
    draw(picture, built) {
      const ctx = canvas.begin();
      if (!ctx) return;
      const { theme, definition } = built;

      ctx.save();
      ctx.strokeStyle = theme.colorNeutralForeground3;
      ctx.globalAlpha = RING_OPACITY;
      ctx.lineWidth = RING_WIDTH_PX;
      ctx.setLineDash(RING_DASH_PX);
      for (const ring of picture.rings) {
        ctx.beginPath();
        ring.points.forEach((p, i) => {
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }
      ctx.restore();
      for (const { label } of picture.rings) {
        if (!label) continue;
        const icon = image(`range:${definition.id}:${label.text}`, () =>
          drawLabel('range', label.text, theme),
        );
        if (!icon) continue;
        const w = icon.width / LABEL_PIXEL_RATIO;
        const h = icon.height / LABEL_PIXEL_RATIO;
        ctx.drawImage(icon, label.at.x - w / 2, label.at.y - h / 2, w, h);
      }

      if (picture.vector) {
        const [from, to] = picture.vector;
        ctx.strokeStyle = theme.avNormal;
        ctx.lineWidth = VECTOR_WIDTH_PX;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }

      if (picture.aircraft) {
        const icon = image(`ownship:${definition.id}`, () =>
          drawOwnshipIcon({
            fill: theme.colorNeutralForeground1,
            outline: theme.colorNeutralBackground1,
          }),
        );
        if (icon) {
          const { at, rotationDeg } = picture.aircraft;
          ctx.translate(at.x, at.y);
          ctx.rotate((rotationDeg * Math.PI) / 180);
          const size = OWNSHIP_ICON_SIZE;
          ctx.drawImage(icon, -size / 2, -size / 2, size, size);
        }
      }
    },
    remove() {
      canvas.remove();
    },
  };
}
