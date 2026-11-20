/**
 * Own-ship symbol drawn on a canvas in theme colours (no sprite server needed). Nose points up
 * (north); MapLibre rotates it by the aircraft heading. A dark outline keeps it visible over any
 * map tile.
 */
export const OWNSHIP_ICON_SIZE = 48;
const PIXEL_RATIO = 2;

export interface OwnshipIconColors {
  readonly fill: string;
  readonly outline: string;
}

export function drawOwnshipIcon(colors: OwnshipIconColors): ImageData | null {
  const size = OWNSHIP_ICON_SIZE * PIXEL_RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const s = size / 48;
  ctx.scale(s, s);
  ctx.beginPath();
  // Simplified airliner planform, 48 x 48 units, nose at the top.
  ctx.moveTo(24, 3);
  ctx.lineTo(27, 10);
  ctx.lineTo(27, 19);
  ctx.lineTo(44, 29);
  ctx.lineTo(44, 33);
  ctx.lineTo(27, 27);
  ctx.lineTo(27, 38);
  ctx.lineTo(32, 42);
  ctx.lineTo(32, 45);
  ctx.lineTo(24, 43);
  ctx.lineTo(16, 45);
  ctx.lineTo(16, 42);
  ctx.lineTo(21, 38);
  ctx.lineTo(21, 27);
  ctx.lineTo(4, 33);
  ctx.lineTo(4, 29);
  ctx.lineTo(21, 19);
  ctx.lineTo(21, 10);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = colors.outline;
  ctx.stroke();
  ctx.fillStyle = colors.fill;
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}

export const OWNSHIP_PIXEL_RATIO = PIXEL_RATIO;
