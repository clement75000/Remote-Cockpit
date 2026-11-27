import type { AviationTheme } from '@remote-cockpit/ui';
import type { LabelStyle } from '../models/airport-layers';

/**
 * Airport labels drawn on a canvas in theme colours (see `labelImageId`).
 * - taxiway: like a taxiway location sign, text in taxiway yellow on the map background;
 * - runway: designator in primary text, framed in warning red like a mandatory sign;
 * - hold / stand: plain text with a halo so it reads over any surface.
 * Every text colour is a theme token with a guaranteed contrast against the surface it sits on.
 */
export const LABEL_PIXEL_RATIO = 2;
const FONT_SIZE = 12;
const PADDING_X = 4;
const PADDING_Y = 2;

interface LabelColors {
  readonly text: string;
  readonly box: string | null;
  readonly border: string | null;
  readonly halo: string;
}

function colorsFor(style: LabelStyle, theme: AviationTheme): LabelColors {
  switch (style) {
    case 'taxiway':
      return {
        text: theme.avTaxiway,
        box: theme.colorNeutralBackground1,
        border: theme.avTaxiway,
        halo: theme.colorNeutralBackground1,
      };
    case 'runway':
      return {
        text: theme.colorNeutralForeground1,
        box: theme.colorNeutralBackground1,
        border: theme.avWarning,
        halo: theme.colorNeutralBackground1,
      };
    case 'hold':
      return {
        text: theme.avWarning,
        box: null,
        border: null,
        halo: theme.colorNeutralBackground1,
      };
    case 'traffic':
      // Other aircraft, in the "selected" cyan used by TCAS-style traffic symbols.
      return {
        text: theme.avSelected,
        box: null,
        border: null,
        halo: theme.colorNeutralBackground1,
      };
    case 'waypoint':
      // Flight plan idents, in the active route colour.
      return {
        text: theme.avManaged,
        box: null,
        border: null,
        halo: theme.colorNeutralBackground1,
      };
    // ATC coverage names: secondary text, never competing with the route or the traffic.
    case 'coverage':
    case 'range':
    case 'stand':
      return {
        text: theme.colorNeutralForeground2,
        box: null,
        border: null,
        halo: theme.colorNeutralBackground1,
      };
  }
}

export function drawLabel(style: LabelStyle, text: string, theme: AviationTheme): ImageData | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const r = LABEL_PIXEL_RATIO;
  const font = `600 ${String(FONT_SIZE * r)}px ${theme.fontFamilyBase}`;
  ctx.font = font;
  const textWidth = Math.ceil(ctx.measureText(text).width);
  canvas.width = textWidth + 2 * PADDING_X * r;
  canvas.height = (FONT_SIZE + 2 * PADDING_Y) * r + 2 * r;
  // Resizing resets the context state.
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const colors = colorsFor(style, theme);
  const lineWidth = 1.5 * r;
  if (colors.box) {
    ctx.fillStyle = colors.box;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (colors.border) {
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(
      lineWidth / 2,
      lineWidth / 2,
      canvas.width - lineWidth,
      canvas.height - lineWidth,
    );
  }
  const x = canvas.width / 2;
  const y = canvas.height / 2;
  if (!colors.box) {
    ctx.strokeStyle = colors.halo;
    ctx.lineWidth = 3 * r;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = colors.text;
  ctx.fillText(text, x, y);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
