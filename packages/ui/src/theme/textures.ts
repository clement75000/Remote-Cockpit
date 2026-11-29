import { AVIATION_PALETTES, AVIATION_TOKEN_KEYS } from './aviation-tokens';
import type { BuiltTheme } from './build-theme';
import { ensureContrast, parseHex, toHex } from './color';
import { NON_TEXT_CONTRAST, TEXT_CONTRAST } from './contrast-requirements';

/**
 * Card materials (docs/architecture/17 §6): a card that replicates a cockpit panel takes that
 * panel's paint, lettering and fasteners, so the page reads as the aircraft rather than a web
 * form. Decoration only: status colours keep their meaning, and every pairing the card uses is
 * contrast-checked against the material (theme.test.ts).
 */
export type CardTexture = 'a320';

export const CARD_TEXTURES: readonly CardTexture[] = ['a320'];

/** The paint and lettering of one panel material, in one lighting. */
export interface PanelPalette {
  /** Panel paint: the card surface. */
  readonly panel: string;
  /** Pushbutton and knob faces, display windows. */
  readonly face: string;
  /** A raised face (knob skirts, selected keys). */
  readonly faceRaised: string;
  /** Lettering printed on the panel. */
  readonly legend: string;
  readonly legendDim: string;
  /** Engraved lines and button bezels. */
  readonly stroke: string;
  readonly strokeLight: string;
  /**
   * Printed schematic lines (fuel feed, hydraulic and electrical networks): green on the real
   * panel. Decoration only, distinct from the status green, which is lit, not printed.
   */
  readonly line: string;
}

/**
 * The panel's integral lighting: lettering lit from behind through the paint. At night it is what
 * the pilot reads the panel by, from barely lit (OFF, the floodlight alone) to a warm glow (BRT).
 */
interface Backlight {
  readonly unlit: string;
  readonly unlitDim: string;
  readonly lit: string;
  readonly litDim: string;
}

/**
 * A320 overhead: matte blue-grey paint, white lettering, black pushbutton faces. The real panel
 * is that colour by day and by night; only its floodlight changes, so Night dims it instead of
 * repainting it (dark adaptation), and its lettering follows the OVHD INTEG LT knob.
 */
const A320 = {
  day: {
    panel: '#4E5D68',
    face: '#16191C',
    faceRaised: '#23282D',
    legend: '#F3F5F6',
    legendDim: '#D5DCE1',
    stroke: '#323C44',
    strokeLight: '#6C7B86',
    line: '#62C46C',
  },
  night: {
    panel: '#24282B',
    face: '#0E0F10',
    faceRaised: '#17191B',
    legend: '#C9B7A6',
    legendDim: '#A89888',
    stroke: '#16191B',
    strokeLight: '#3A3F43',
    line: '#6F9558',
  },
  backlight: {
    unlit: '#8C8176',
    unlitDim: '#7F756B',
    lit: '#FFD9A8',
    litDim: '#EBC696',
  },
} as const satisfies Readonly<{ day: PanelPalette; night: PanelPalette; backlight: Backlight }>;

const PALETTES: Readonly<Record<CardTexture, typeof A320>> = { a320: A320 };

/** What lights the panel: OVHD INTEG LT, 0–100 %, or `null` when the aircraft does not say. */
export interface PanelLighting {
  readonly integral: number | null;
}

const NO_LIGHTING: PanelLighting = { integral: null };

/** 0–1 share of the integral lighting, or `null` when it does not show (by day, or unknown). */
function backlightLevel(built: BuiltTheme, lighting: PanelLighting): number | null {
  if (built.definition.id !== 'night' || lighting.integral === null) return null;
  return Math.min(1, Math.max(0, lighting.integral / 100));
}

const mix = (from: string, to: string, share: number): string => {
  const [r1, g1, b1] = parseHex(from);
  const [r2, g2, b2] = parseHex(to);
  const lerp = (x: number, y: number) => x + (y - x) * share;
  return toHex([lerp(r1, r2), lerp(g1, g2), lerp(b1, b2)]);
};

/** The colours a material puts on each surface (exported for the contrast tests). */
export function panelPalette(
  built: BuiltTheme,
  texture: CardTexture,
  lighting: PanelLighting = NO_LIGHTING,
): PanelPalette {
  const material = PALETTES[texture];
  if (built.definition.id !== 'night') return material.day;
  const level = backlightLevel(built, lighting);
  if (level === null) return material.night;
  const { night, backlight } = material;
  // Never below text contrast: with the knob OFF the floodlight still shows the lettering.
  return {
    ...night,
    legend: ensureContrast(mix(backlight.unlit, backlight.lit, level), night.panel, TEXT_CONTRAST),
    legendDim: ensureContrast(
      mix(backlight.unlitDim, backlight.litDim, level),
      night.panel,
      TEXT_CONTRAST,
    ),
  };
}

export type PanelVars = Readonly<Record<`--${string}`, string>>;

/** Printed lettering: a dark edge under each stroke, as paint standing on the panel. */
const ENGRAVING = '0 1px 0 rgb(0 0 0 / 55%)';

/**
 * CSS variables that put a card under the panel material: Fluent's neutral tokens are remapped to
 * the panel's paint, and the aviation colours are taken from the theme (its CVD, Night or high
 * contrast tuning stays) but made readable on the black faces. A light theme's aviation colours
 * are built for white surfaces, so on the panel the dark-surface palette stands in for them.
 */
export function panelMaterialVars(
  built: BuiltTheme,
  texture: CardTexture,
  lighting: PanelLighting = NO_LIGHTING,
): PanelVars {
  const palette = panelPalette(built, texture, lighting);
  const level = backlightLevel(built, lighting);
  const dark = built.definition.mode === 'dark';
  const glow =
    level === null || level === 0
      ? ''
      : `, 0 0 ${(4 * level).toFixed(1)}px color-mix(in srgb, ${PALETTES[texture].backlight.lit} ${String(Math.round(55 * level))}%, transparent)`;
  const vars: Record<`--${string}`, string> = {
    '--colorNeutralBackground1': palette.face,
    '--colorNeutralBackground2': palette.panel,
    '--colorNeutralBackground3': palette.face,
    '--colorNeutralBackground4': palette.faceRaised,
    '--colorNeutralForeground1': palette.legend,
    '--colorNeutralForeground2': palette.legend,
    '--colorNeutralForeground3': palette.legendDim,
    '--colorNeutralForeground4': palette.legendDim,
    '--colorNeutralStroke1': palette.stroke,
    '--colorNeutralStroke2': palette.strokeLight,
    '--avPanelLegend': palette.legend,
    '--rc-panel-line': palette.line,
    '--rc-legend-shadow': ENGRAVING + glow,
    // Relief: knob domes and knurling, key domes, the glass of unlit lenses (0 off the panel).
    '--rc-relief': '1',
    // Brand-coloured details turn into the panel's: icons in its lettering, a selected chip
    // (the camera view showing) as a black face lit in the selected colour.
    '--colorBrandForeground1': palette.legend,
    '--colorBrandBackground': palette.faceRaised,
    '--colorBrandBackgroundHover': palette.faceRaised,
    '--colorBrandBackgroundPressed': palette.face,
  };
  for (const key of AVIATION_TOKEN_KEYS) {
    if (key === 'avPanelLegend') continue;
    const themed = built.theme[key];
    const base = dark ? themed : AVIATION_PALETTES.dark[key];
    // Lit on the faces (text), shown on the paint as marks (non-text).
    const onFace = ensureContrast(base, palette.face, TEXT_CONTRAST);
    vars[`--${key}`] = ensureContrast(onFace, palette.panel, NON_TEXT_CONTRAST);
  }
  vars['--colorNeutralForegroundOnBrand'] = vars['--avSelected'] ?? palette.legend;
  return vars;
}

/**
 * Matte powder-coat grain: fractal noise, grey and almost transparent, so it reads on the paint
 * without moving any contrast.
 */
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E" +
  "%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E" +
  "%3CfeColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0.11 0'/%3E%3C/filter%3E" +
  "%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E\")";

/**
 * A Dzus fastener, as each overhead panel is held: a domed head lit from the top left, its slot
 * at 45°, 9 px across. Drawn once as an SVG and placed in the four corners, inside the card's padding.
 */
const FASTENER =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='9' viewBox='0 0 12 12'%3E" +
  "%3Cdefs%3E%3CradialGradient id='h' cx='0.35' cy='0.3' r='0.75'%3E%3Cstop offset='0' stop-color='%23aab4bb'/%3E" +
  "%3Cstop offset='0.6' stop-color='%23667480'/%3E%3Cstop offset='1' stop-color='%233a454d'/%3E%3C/radialGradient%3E%3C/defs%3E" +
  "%3Ccircle cx='6' cy='6' r='5.5' fill='%23000' fill-opacity='0.35'/%3E" +
  "%3Ccircle cx='6' cy='6' r='4.6' fill='url(%23h)'/%3E" +
  "%3Cpath d='M3.4 8.6 8.6 3.4' stroke='%23252c31' stroke-width='1.3' stroke-linecap='round'/%3E%3C/svg%3E\")";

/**
 * The same gap from both edges in all four corners, as each panel's screws sit. 5 px + 9 px ends
 * inside the card's 12 px side padding, clear of the controls.
 */
export const FASTENER_INSET = '5px';

/** A fastener's diameter: things lined up on the screws (the overhead's side legends) use it. */
export const FASTENER_SIZE = '9px';

/** The four fasteners, one per corner, then the light and the grain from the card's corner. */
const FASTENER_POSITIONS = [
  `left ${FASTENER_INSET} top ${FASTENER_INSET}`,
  `right ${FASTENER_INSET} top ${FASTENER_INSET}`,
  `left ${FASTENER_INSET} bottom ${FASTENER_INSET}`,
  `right ${FASTENER_INSET} bottom ${FASTENER_INSET}`,
  '0 0',
  '0 0',
].join(', ');

/**
 * CSS for `makeStyles`: the material's surface texture. Its colours come from `panelMaterialVars`.
 */
export const cardTextures: Readonly<
  Record<
    CardTexture,
    {
      readonly backgroundImage: string;
      readonly backgroundRepeat: string;
      readonly backgroundPosition: string;
      readonly boxShadow: string;
      readonly textShadow: string;
    }
  >
> = {
  /**
   * A320 overhead panel: grain, a soft floodlight from above, four fasteners, and the bevel of a
   * panel set into the overhead (a light top edge, a dark bottom edge).
   */
  a320: {
    backgroundImage: [
      FASTENER,
      FASTENER,
      FASTENER,
      FASTENER,
      'linear-gradient(180deg, rgb(255 255 255 / 7%), transparent 35%, rgb(0 0 0 / 10%))',
      GRAIN,
    ].join(', '),
    backgroundRepeat: 'no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, repeat',
    backgroundPosition: FASTENER_POSITIONS,
    /** Inherited by every legend on the paint; the card resets it on button faces. */
    textShadow: 'var(--rc-legend-shadow, none)',
    boxShadow:
      'inset 0 1px 0 rgb(255 255 255 / 12%), inset 0 -1px 0 rgb(0 0 0 / 35%), 0 1px 2px rgb(0 0 0 / 40%)',
  },
};
