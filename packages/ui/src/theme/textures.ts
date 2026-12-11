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
  /**
   * The overhead's structure between the panels: the dark seams each panel module sits in.
   * Decoration only; the panels carry their own border.
   */
  readonly frame: string;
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
    // A step darker than the paint's mean: the daylight pool brings the overhead's middle to it.
    panel: '#485661',
    face: '#16191C',
    faceRaised: '#23282D',
    legend: '#F3F5F6',
    legendDim: '#E0E5E9',
    stroke: '#323C44',
    strokeLight: '#6C7B86',
    line: '#6ACC74',
    frame: '#1F2529',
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
    frame: '#0F1112',
  },
  backlight: {
    unlit: '#8C8176',
    unlitDim: '#7F756B',
    lit: '#FFD9A8',
    litDim: '#EBC696',
  },
} as const satisfies Readonly<{ day: PanelPalette; night: PanelPalette; backlight: Backlight }>;

const PALETTES: Readonly<Record<CardTexture, typeof A320>> = { a320: A320 };

/** The DOME light switch of the INT LT panel: the flood that lights the overhead at night. */
export type DomeLight = 'off' | 'dim' | 'brt';

/** What lights the panel; `null` when the aircraft does not say. */
export interface PanelLighting {
  /** OVHD INTEG LT, 0–100 %: the lettering lit from behind. */
  readonly integral: number | null;
  /** The DOME light: the flood over the whole overhead (Night only). */
  readonly dome?: DomeLight | null;
}

const NO_LIGHTING: PanelLighting = { integral: null };

/**
 * The light falling across a whole overhead (not panel by panel): a pool from above and the
 * shade toward its edges, blended into the paint with `soft-light`. It lights the paint only, as
 * a floodlight does: the faces, the lit lenses and the lettering stand on top of it, unchanged.
 */
export interface PanelFlood {
  /** Peak white share at the top of the pool, 0–1. */
  readonly light: number;
  /** Peak black share in the far corners, 0–1. */
  readonly shade: number;
  /** Width of the lit pool, % of the overhead's width. */
  readonly pool: number;
}

/** By day: daylight through the windscreen and the side windows, the whole overhead lit. */
const DAYLIGHT: PanelFlood = { light: 0.18, shade: 0.3, pool: 130 };

/** At night, by the DOME switch: an even wash (BRT), a pool overhead (DIM), dark (OFF). */
const DOME_FLOOD: Readonly<Record<DomeLight, PanelFlood>> = {
  brt: { light: 0.22, shade: 0.25, pool: 120 },
  dim: { light: 0.14, shade: 0.35, pool: 80 },
  off: { light: 0, shade: 0.4, pool: 60 },
};

/** The flood over an overhead in this theme and lighting (exported for the contrast tests). */
export function panelFlood(built: BuiltTheme, lighting: PanelLighting = NO_LIGHTING): PanelFlood {
  if (built.definition.id !== 'night') return DAYLIGHT;
  return DOME_FLOOD[lighting.dome ?? 'dim'];
}

const percent = (share: number) => `${String(Math.round(share * 100))}%`;

/** The flood as two CSS layers: the pool from the top centre, and the shade to the edges. */
function floodVars({ light, shade, pool }: PanelFlood): PanelVars {
  return {
    '--rc-flood-pool': `radial-gradient(ellipse ${String(pool)}% ${String(Math.round(pool * 0.75))}% at 50% 0%, rgb(255 255 255 / ${percent(light)}), transparent)`,
    '--rc-flood-shade': `radial-gradient(ellipse 150% 130% at 50% 0%, transparent 50%, rgb(0 0 0 / ${percent(shade)}))`,
  };
}

/** W3C `soft-light` of one sRGB channel under a black (0) or white (1) source. */
const softLight = (base: number, source: 0 | 1): number => {
  if (source === 0) return base * base;
  return base <= 0.25 ? ((16 * base - 12) * base + 4) * base : Math.sqrt(base);
};

/**
 * The paint where the flood is strongest: under its pool (`light`) or in its darkest corner
 * (`shade`). The contrast tests check everything printed on the paint at both ends.
 */
export function underFlood(colour: string, flood: PanelFlood, end: 'light' | 'shade'): string {
  const [source, share] =
    end === 'light' ? ([1, flood.light] as const) : ([0, flood.shade] as const);
  const [r, g, b] = parseHex(colour);
  const blend = (c: number) => c + (softLight(c, source) - c) * share;
  return toHex([blend(r), blend(g), blend(b)]);
}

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
  const flood = panelFlood(built, lighting);
  // The paint at both ends of the flood: marks on it stay visible across the whole overhead.
  const paint = [
    palette.panel,
    underFlood(palette.panel, flood, 'light'),
    underFlood(palette.panel, flood, 'shade'),
  ];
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
    '--rc-panel-frame': palette.frame,
    ...floodVars(flood),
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
    vars[`--${key}`] = paint.reduce(
      (colour, surface) => ensureContrast(colour, surface, NON_TEXT_CONTRAST),
      onFace,
    );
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
 * Satin paint: a soft, very low-frequency unevenness in the sheen under the grain, so the large
 * panels do not read as one flat fill. Grey both ways from the middle, at 5 %.
 */
const SATIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='480' height='480'%3E" +
  "%3Cfilter id='s'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.011' numOctaves='2' stitchTiles='stitch'/%3E" +
  "%3CfeColorMatrix values='1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0.05'/%3E%3C/filter%3E" +
  "%3Crect width='100%25' height='100%25' filter='url(%23s)'/%3E%3C/svg%3E\")";

/**
 * A Dzus fastener, as each overhead panel is held: a domed head lit from the top left, its slot
 * at `angle` degrees, 9 px across. Drawn once per angle as an SVG.
 */
const fastener = (angle: number): string =>
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='9' viewBox='0 0 12 12'%3E" +
  "%3Cdefs%3E%3CradialGradient id='h' cx='0.35' cy='0.3' r='0.75'%3E%3Cstop offset='0' stop-color='%23aab4bb'/%3E" +
  "%3Cstop offset='0.6' stop-color='%23667480'/%3E%3Cstop offset='1' stop-color='%233a454d'/%3E%3C/radialGradient%3E%3C/defs%3E" +
  "%3Ccircle cx='6' cy='6' r='5.5' fill='%23000' fill-opacity='0.35'/%3E" +
  "%3Ccircle cx='6' cy='6' r='4.6' fill='url(%23h)'/%3E" +
  `%3Cpath d='M2.4 6H9.6' transform='rotate(${String(angle)} 6 6)' stroke='%23252c31' stroke-width='1.3' stroke-linecap='round'/%3E%3C/svg%3E")`;

/**
 * A quarter-turn fastener stops wherever it locked: its slot can point any way. Six angles, so
 * neighbouring panels never repeat one pattern.
 */
const SLOT_ANGLES = [-45, -10, 25, 60, 95, 130] as const;
const FASTENERS = SLOT_ANGLES.map(fastener);

/** The slot a panel shows when it has no seed: the one every fastener had before. */
const FASTENER = fastener(-45);

/**
 * The same gap from both edges in all four corners, as each panel's screws sit. 5 px + 9 px ends
 * inside the card's 12 px side padding, clear of the controls.
 */
export const FASTENER_INSET = '5px';

/** A fastener's diameter: things lined up on the screws (the overhead's side legends) use it. */
export const FASTENER_SIZE = '9px';

/** Each fastener of a panel: its four corners, then along its long edges (top and bottom). */
const FASTENER_SPOTS = ['tl', 'tr', 'bl', 'br', 'top-a', 'top-b', 'bottom-a', 'bottom-b'] as const;
type FastenerSpot = (typeof FASTENER_SPOTS)[number];

/**
 * The slot of each of a panel's fasteners, picked from `seed` (the card's id): the same every
 * render, different from panel to panel.
 */
export function fastenerVars(seed: string): PanelVars {
  // FNV-1a: a small, stable hash; four bits of it per fastener.
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193) >>> 0;
  }
  const vars: Record<`--${string}`, string> = {};
  FASTENER_SPOTS.forEach((spot, i) => {
    const bits = (hash >>> ((i * 4) % 32)) & 0xf;
    vars[`--rc-fastener-${spot}`] = FASTENERS[bits % FASTENERS.length] ?? FASTENER;
  });
  return vars;
}

/**
 * How many fasteners hold a panel's long edge, by its width in CSS pixels: the two corners, one
 * more in the middle of the bottom edge from 560 px (HYD, FUEL), two at the thirds of both edges
 * from 900 px (FIRE, ELEC, AIR COND across the overhead).
 */
export function edgeFasteners(width: number): 2 | 3 | 4 {
  if (width >= 900) return 4;
  if (width >= 560) return 3;
  return 2;
}

/** The attribute a frame puts on a panel with more than two fasteners per edge (`3` or `4`). */
export const EDGE_FASTENERS_ATTRIBUTE = 'data-rc-edge-fasteners';

/** One fastener along a panel's long edge. */
export type EdgeFastener = 'top-a' | 'top-b' | 'bottom-a' | 'bottom-b';

interface EdgeFastenerSpot {
  readonly spot: EdgeFastener;
  readonly edge: 'top' | 'bottom';
  /** How far along the edge it belongs, 0 to 1. */
  readonly along: number;
}

/** Where a long edge's own fasteners belong, by `edgeFasteners`' count. */
export const EDGE_FASTENER_SPOTS: Readonly<Record<2 | 3 | 4, readonly EdgeFastenerSpot[]>> = {
  2: [],
  3: [{ spot: 'bottom-a', edge: 'bottom', along: 0.5 }],
  4: [
    { spot: 'top-a', edge: 'top', along: 1 / 3 },
    { spot: 'top-b', edge: 'top', along: 2 / 3 },
    { spot: 'bottom-a', edge: 'bottom', along: 1 / 3 },
    { spot: 'bottom-b', edge: 'bottom', along: 2 / 3 },
  ],
};

/** The custom property a frame sets with an edge fastener's left offset, in px. */
export const edgeFastenerX = (spot: EdgeFastener): `--${string}` => `--rc-edge-${spot}-x`;

/** A horizontal span of something printed or mounted along an edge, in px from the panel's left. */
export interface EdgeSpan {
  readonly left: number;
  readonly right: number;
}

/** The clear paint a fastener keeps around it, from a legend or a control. */
const FASTENER_CLEARANCE = 6;
const FASTENER_PX = 9;
const INSET_PX = 5;

/** The band along an edge a fastener takes, clearance included, in px from that edge. */
export const EDGE_BAND = {
  from: INSET_PX - FASTENER_CLEARANCE,
  to: INSET_PX + FASTENER_PX + FASTENER_CLEARANCE,
};

/**
 * The left offset of a fastener that belongs at `ideal` (px) on an edge `width` px long, moved to
 * the nearest place clear of `taken` (legends and controls in its band): a panel's screws sit in
 * bare paint, not against a label. It moves at most a tenth of the edge; with no clear place in
 * reach it stays where it belongs.
 */
export function clearEdgeSpot(ideal: number, width: number, taken: readonly EdgeSpan[]): number {
  const min = INSET_PX + FASTENER_PX + FASTENER_CLEARANCE;
  const max = width - min - FASTENER_PX;
  const clear = (x: number) =>
    x >= min &&
    x <= max &&
    taken.every(
      (s) => s.right <= x - FASTENER_CLEARANCE || s.left >= x + FASTENER_PX + FASTENER_CLEARANCE,
    );
  const reach = Math.round(width / 10);
  const start = Math.round(ideal);
  for (let d = 0; d <= reach; d++) {
    if (clear(start + d)) return start + d;
    if (clear(start - d)) return start - d;
  }
  return start;
}

/** Where a fastener belongs along an edge `width` px long, before it is moved clear. */
export const idealEdgeSpot = (width: number, along: number): number =>
  (width - FASTENER_PX) * along;

/** Where a long edge's own fasteners sit: in the middle (3), or at the thirds (4). */
const EDGE_SPACING = { 3: ['50%', '50%'], 4: ['33.333%', '66.667%'] } as const;

/**
 * CSS for `makeStyles`: the fasteners along a panel's long edges, by the attribute its frame
 * sets. Without it, a panel has its four corners only.
 */
export const edgeFastenerStyles = Object.fromEntries(
  ([3, 4] as const).map((count) => {
    const [a, b] = EDGE_SPACING[count];
    const image = (spot: FastenerSpot) => `var(--rc-fastener-${spot}, ${FASTENER})`;
    return [
      `&[${EDGE_FASTENERS_ATTRIBUTE}="${String(count)}"]`,
      {
        '--rc-edge-a': a,
        '--rc-edge-b': b,
        // One in the middle goes on the bottom edge only: the top's middle is where a mid-width
        // panel centres a legend (FUEL's X FEED). The bottom padding never holds controls.
        '--rc-edge-top-a': count === 4 ? image('top-a') : 'none',
        '--rc-edge-bottom-a': image('bottom-a'),
        '--rc-edge-top-b': count === 4 ? image('top-b') : 'none',
        '--rc-edge-bottom-b': count === 4 ? image('bottom-b') : 'none',
      },
    ];
  }),
);

/**
 * Where a panel sits in its frame (`--rc-flood-x/y`, `--rc-flood-w/h`, set by the frame): the
 * flood's layers are drawn at the frame's size from the frame's corner, so one light runs across
 * every panel and seam. A panel outside a frame has none, and its own light instead.
 */
const FLOOD_POSITION = 'var(--rc-flood-x, 0) var(--rc-flood-y, 0)';
const FLOOD_SIZE = 'var(--rc-flood-w, 100%) var(--rc-flood-h, 100%)';

/** A panel lit on its own: a soft floodlight from above, unless a `panelFrame` lights them all. */
const OWN_LIGHT =
  'linear-gradient(180deg, rgb(255 255 255 / 7%), transparent 35%, rgb(0 0 0 / 10%))';

/** One background layer of a material, top first. */
interface Layer {
  readonly image: string;
  readonly position: string;
  readonly size?: string;
  readonly repeat?: 'repeat';
  readonly blend?: 'soft-light';
}

const cornerFastener = (spot: FastenerSpot, position: string): Layer => ({
  image: `var(--rc-fastener-${spot}, ${FASTENER})`,
  position,
});

/** At the frame's clear spot (`edgeFastenerX`) once measured, at the third or middle before. */
const edgeFastener = (layer: EdgeFastener): Layer => ({
  image: `var(--rc-edge-${layer}, none)`,
  position: `left var(${edgeFastenerX(layer)}, var(--rc-edge-${layer.endsWith('a') ? 'a' : 'b'}, 50%)) ${layer.startsWith('top') ? 'top' : 'bottom'} ${FASTENER_INSET}`,
});

/**
 * A320 panel layers, top first: the fasteners (corners, then along the long edges), the flood
 * (pool and shade), the panel's own light, the satin and the grain.
 */
const A320_LAYERS: readonly Layer[] = [
  cornerFastener('tl', `left ${FASTENER_INSET} top ${FASTENER_INSET}`),
  cornerFastener('tr', `right ${FASTENER_INSET} top ${FASTENER_INSET}`),
  cornerFastener('bl', `left ${FASTENER_INSET} bottom ${FASTENER_INSET}`),
  cornerFastener('br', `right ${FASTENER_INSET} bottom ${FASTENER_INSET}`),
  edgeFastener('top-a'),
  edgeFastener('top-b'),
  edgeFastener('bottom-a'),
  edgeFastener('bottom-b'),
  {
    image: 'var(--rc-framed-pool, none)',
    position: FLOOD_POSITION,
    size: FLOOD_SIZE,
    blend: 'soft-light',
  },
  {
    image: 'var(--rc-framed-shade, none)',
    position: FLOOD_POSITION,
    size: FLOOD_SIZE,
    blend: 'soft-light',
  },
  { image: `var(--rc-panel-own-light, ${OWN_LIGHT})`, position: '0 0' },
  { image: SATIN, position: '0 0', repeat: 'repeat' },
  { image: GRAIN, position: '0 0', repeat: 'repeat' },
];

const layerList = (layers: readonly Layer[], pick: (layer: Layer) => string) =>
  layers.map(pick).join(', ');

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
      readonly backgroundSize: string;
      readonly backgroundBlendMode: string;
      readonly boxShadow: string;
      readonly textShadow: string;
    }
  >
> = {
  /**
   * A320 overhead panel: satin paint with its grain, its own light (unless in a frame), its
   * fasteners, and the bevel of a panel set into the overhead (a light top edge, a dark bottom).
   */
  a320: {
    backgroundImage: layerList(A320_LAYERS, (l) => l.image),
    backgroundRepeat: layerList(A320_LAYERS, (l) => l.repeat ?? 'no-repeat'),
    backgroundPosition: layerList(A320_LAYERS, (l) => l.position),
    backgroundSize: layerList(A320_LAYERS, (l) => l.size ?? 'auto'),
    backgroundBlendMode: layerList(A320_LAYERS, (l) => l.blend ?? 'normal'),
    /** Inherited by every legend on the paint; the card resets it on button faces. */
    textShadow: 'var(--rc-legend-shadow, none)',
    boxShadow:
      'inset 0 1px 0 rgb(255 255 255 / 12%), inset 0 -1px 0 rgb(0 0 0 / 35%), 0 1px 2px rgb(0 0 0 / 40%)',
  },
};

/** The dark seam between two panels of an overhead, and around them in its frame. */
export const PANEL_SEAM = '6px';

/**
 * CSS for `makeStyles`: the overhead's frame holding the panels, lit by the one flood that also
 * lights every panel in it (each draws its share, placed by `--rc-flood-*`). Colours and light
 * come from `panelMaterialVars`; the panels inside drop their own light.
 */
export const panelFrame = {
  padding: PANEL_SEAM,
  backgroundColor: 'var(--rc-panel-frame)',
  backgroundImage: ['var(--rc-flood-pool)', 'var(--rc-flood-shade)', GRAIN].join(', '),
  backgroundBlendMode: 'soft-light, soft-light, normal',
  // Recessed into the ceiling: shade under the top edge.
  boxShadow: 'inset 0 2px 4px rgb(0 0 0 / 50%)',
  '--rc-framed-pool': 'var(--rc-flood-pool)',
  '--rc-framed-shade': 'var(--rc-flood-shade)',
  '--rc-panel-own-light': 'none',
  '--rc-panel-seam': PANEL_SEAM,
} as const;
