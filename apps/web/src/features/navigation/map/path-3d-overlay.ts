import type { AviationTheme, BuiltTheme } from '@remote-cockpit/ui';
import type { Path3dPicture, PictureTone } from '../models/path-3d-picture';
import type { ScreenPoint } from '../models/ownship-overlay';
import { createOverlayCanvas } from './overlay-canvas';

/** Poles, gates, aircraft and labels of the 3D path, drawn over the map in theme colours. */
export interface Path3dOverlay {
  /** Width of a label's text, in CSS pixels. */
  measure(text: string, built: BuiltTheme): number;
  draw(picture: Path3dPicture, built: BuiltTheme): void;
  remove(): void;
}

const HALO_PX = 1.5;
const DOT_RADIUS_PX = 5;
const DASH_PX = [4, 4];

const fontOf = (theme: AviationTheme): string => `600 12px ${theme.fontFamilyBase}`;

function toneColor(tone: PictureTone, theme: AviationTheme): string {
  switch (tone) {
    case 'advisory':
      return theme.avAdvisory;
    case 'caution':
      return theme.avCaution;
    case 'managed':
      return theme.avManaged;
    case 'neutral':
      return theme.colorNeutralForeground2;
    case 'aircraft':
      return theme.colorNeutralForeground1;
  }
}

function trace(ctx: CanvasRenderingContext2D, points: readonly ScreenPoint[]): void {
  ctx.beginPath();
  points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
}

function paint(ctx: CanvasRenderingContext2D, picture: Path3dPicture, theme: AviationTheme): void {
  // Every mark has an outline in the background colour, so it reads over any map tile.
  const halo = theme.colorNeutralBackground1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const line of picture.lines) {
    trace(ctx, [line.from, line.to]);
    ctx.setLineDash([]);
    ctx.strokeStyle = halo;
    ctx.lineWidth = line.width + 2 * HALO_PX;
    ctx.stroke();
    ctx.setLineDash(line.dashed ? DASH_PX : []);
    ctx.strokeStyle = toneColor(line.tone, theme);
    ctx.lineWidth = line.width;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const dot of picture.dots) {
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, DOT_RADIUS_PX, 0, 2 * Math.PI);
    ctx.fillStyle = halo;
    ctx.strokeStyle = theme.avAdvisory;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
  }
  for (const { points, tone } of picture.shapes) {
    trace(ctx, points);
    ctx.closePath();
    ctx.strokeStyle = halo;
    ctx.lineWidth = 2 * HALO_PX;
    ctx.stroke();
    ctx.fillStyle = toneColor(tone, theme);
    ctx.fill();
  }
  ctx.font = fontOf(theme);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { text, tone, box } of picture.labels) {
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = toneColor(tone, theme);
    ctx.fillText(text, x, y);
  }
}

export function createPath3dOverlay(parent: HTMLElement): Path3dOverlay {
  const canvas = createOverlayCanvas(parent, 'path-3d-overlay');
  const ruler = document.createElement('canvas').getContext('2d');
  return {
    measure(text, { theme }) {
      if (!ruler) return 0;
      ruler.font = fontOf(theme);
      return ruler.measureText(text).width;
    },
    draw(picture, { theme }) {
      const ctx = canvas.begin();
      if (ctx) paint(ctx, picture, theme);
    },
    remove() {
      canvas.remove();
    },
  };
}
