/**
 * Colour maths for the theme system: sRGB hex <-> OKLCH (perceptually uniform, so ramps built
 * by stepping lightness look evenly spaced for every hue) and WCAG 2.x contrast.
 * Pure functions, no dependencies.
 */

export interface Oklch {
  /** Perceived lightness, 0..1. */
  readonly l: number;
  /** Chroma, 0..~0.37 within sRGB. */
  readonly c: number;
  /** Hue angle in degrees. */
  readonly h: number;
}

type Rgb = readonly [number, number, number]; // 0..1, gamma-encoded sRGB

const mapRgb = (rgb: Rgb, fn: (channel: number) => number): Rgb => [
  fn(rgb[0]),
  fn(rgb[1]),
  fn(rgb[2]),
];

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export const isHexColor = (value: string): boolean => HEX.test(value);

export function parseHex(hex: string): Rgb {
  const match = HEX.exec(hex.trim());
  if (!match?.[1]) throw new RangeError(`Not a hex colour: ${hex}`);
  const digits = match[1].length === 3 ? match[1].replace(/./g, (d) => d + d) : match[1];
  const channel = (i: number) => parseInt(digits.slice(i, i + 2), 16) / 255;
  return [channel(0), channel(2), channel(4)];
}

export function toHex([r, g, b]: Rgb): string {
  const channel = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** WCAG relative luminance, 0 (black) .. 1 (white). */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = mapRgb(parseHex(hex), toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1..21. Symmetric. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// OKLab, Björn Ottosson (2020).
function linearToOklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function hexToOklch(hex: string): Oklch {
  const [L, a, b] = linearToOklab(mapRgb(parseHex(hex), toLinear));
  const c = Math.hypot(a, b);
  const h = c < 1e-6 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
}

const inGamut = (rgb: Rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

function oklchToLinear({ l, c, h }: Oklch): Rgb {
  const rad = (h * Math.PI) / 180;
  return oklabToLinear([l, c * Math.cos(rad), c * Math.sin(rad)]);
}

/**
 * OKLCH → hex. Out-of-gamut colours keep lightness and hue and lose chroma (binary search),
 * which preserves the perceived "step" of a ramp better than channel clipping.
 */
export function oklchToHex(color: Oklch): string {
  const l = Math.min(1, Math.max(0, color.l));
  let lo = 0;
  let hi = Math.max(0, color.c);
  if (!inGamut(oklchToLinear({ l, c: hi, h: color.h }))) {
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear({ l, c: mid, h: color.h }))) lo = mid;
      else hi = mid;
    }
    hi = lo;
  }
  return toHex(mapRgb(oklchToLinear({ l, c: hi, h: color.h }), toGamma));
}

/**
 * Returns `foreground` unchanged if it reaches `minRatio` against `background`; otherwise the
 * closest colour of the same hue (lightness moved away from the background) that does.
 * Falls back to black/white when even that cannot reach the ratio.
 */
export function ensureContrast(foreground: string, background: string, minRatio: number): string {
  if (contrastRatio(foreground, background) >= minRatio) return foreground.toUpperCase();
  const base = hexToOklch(foreground);
  const lighten = relativeLuminance(background) < 0.18;
  const extreme = lighten ? '#FFFFFF' : '#000000';
  if (contrastRatio(extreme, background) < minRatio) return extreme;
  let lo = base.l;
  let hi = lighten ? 1 : 0;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (contrastRatio(oklchToHex({ ...base, l: mid }), background) >= minRatio) hi = mid;
    else lo = mid;
  }
  const candidate = oklchToHex({ ...base, l: hi });
  return contrastRatio(candidate, background) >= minRatio ? candidate : extreme;
}

/** Fluent brand ramp keys. */
export const RAMP_STEPS = [
  10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160,
] as const;
export type RampStep = (typeof RAMP_STEPS)[number];

/**
 * 16-step ramp from a single accent colour: lightness is evenly spaced in OKLCH (0.13 → 0.96),
 * hue is the accent's, chroma peaks mid-ramp and tapers towards black and white. Because the
 * lightness of every step is fixed, any accent yields a ramp with the same contrast behaviour.
 */
export function generateRamp(accent: string): Record<RampStep, string> {
  const seed = hexToOklch(accent);
  const chroma = Math.max(seed.c, 0.02);
  const at = (index: number): string => {
    const t = index / (RAMP_STEPS.length - 1);
    const taper = Math.max(0.25, 1 - ((t - 0.5) / 0.5) ** 2 * 0.75);
    return oklchToHex({ l: 0.13 + 0.83 * t, c: chroma * taper, h: seed.h });
  };
  return {
    10: at(0),
    20: at(1),
    30: at(2),
    40: at(3),
    50: at(4),
    60: at(5),
    70: at(6),
    80: at(7),
    90: at(8),
    100: at(9),
    110: at(10),
    120: at(11),
    130: at(12),
    140: at(13),
    150: at(14),
    160: at(15),
  };
}
