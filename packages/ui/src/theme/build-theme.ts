import {
  createDarkTheme,
  createLightTheme,
  type BrandVariants,
  type Theme,
} from '@fluentui/react-components';
import type { AviationTokens } from './aviation-tokens';
import { contrastRatio, ensureContrast, generateRamp, isHexColor } from './color';
import {
  CONTRAST_REQUIREMENTS,
  type ContrastRequirement,
  type ThemeTokenKey,
} from './contrast-requirements';
import {
  DEFAULT_MAP_TUNING,
  PRESETS,
  customDefinition,
  type MapRasterTuning,
  type PresetId,
  type ThemeDefinition,
  type ThemeMode,
} from './definitions';

export type AviationTheme = Theme & AviationTokens;

export interface ContrastCheck extends ContrastRequirement {
  readonly ratio: number;
  readonly passes: boolean;
}

export interface TokenAdjustment {
  readonly token: ThemeTokenKey;
  readonly from: string;
  readonly to: string;
}

export interface ThemeReport {
  /** Tokens the builder changed to meet a contrast requirement. */
  readonly adjustments: readonly TokenAdjustment[];
  readonly checks: readonly ContrastCheck[];
  readonly passes: boolean;
}

export interface BuiltTheme {
  readonly definition: ThemeDefinition;
  readonly theme: AviationTheme;
  readonly report: ThemeReport;
  /** Base-map toning for this theme. */
  readonly map: MapRasterTuning;
}

/** What the user picked: a preset, or their own accent + base. */
export type ThemeSelection =
  | { readonly kind: 'preset'; readonly id: PresetId }
  | { readonly kind: 'custom'; readonly accent: string; readonly mode: ThemeMode };

/**
 * Tokens whose colour may be moved to satisfy a requirement. When a pair fails, the "adjustable"
 * side moves away from the other. Text on brand buttons is fixed (white/black): the button
 * background moves instead.
 */
const ADJUST_BACKGROUND: ReadonlySet<ThemeTokenKey> = new Set([
  'colorBrandBackground',
  'colorBrandBackgroundHover',
  'colorBrandBackgroundPressed',
]);

function toBrandVariants(accent: string): BrandVariants {
  return generateRamp(accent);
}

type MutableTheme = Record<string, string | number>;

const read = (theme: MutableTheme, key: ThemeTokenKey): string | null => {
  const value = theme[key];
  return typeof value === 'string' && isHexColor(value) ? value : null;
};

/**
 * B612 and B612 Mono: commissioned by Airbus for cockpit displays, OFL licensed, self-hosted by
 * the web app (no network font request in the cockpit). Readouts use the mono face.
 */
export const COCKPIT_FONTS = {
  fontFamilyBase:
    "'B612', 'Segoe UI Variable', 'Segoe UI', system-ui, -apple-system, Roboto, sans-serif",
  fontFamilyMonospace: "'B612 Mono', ui-monospace, 'Cascadia Mono', Consolas, monospace",
} as const;

/**
 * Builds a complete theme from a definition and guarantees every `CONTRAST_REQUIREMENTS` pair.
 * Deterministic and pure; results are cached by `resolveTheme`.
 */
export function buildTheme(definition: ThemeDefinition): BuiltTheme {
  const accent = isHexColor(definition.accent) ? definition.accent : '#1A5EAF';
  const brand = toBrandVariants(accent);
  const base = definition.mode === 'light' ? createLightTheme(brand) : createDarkTheme(brand);
  const theme: MutableTheme = {
    ...base,
    ...COCKPIT_FONTS,
    ...definition.neutrals,
    ...definition.aviation,
  };

  const adjustments: TokenAdjustment[] = [];
  // Two passes: an adjusted background (brand buttons) can affect a later pair.
  for (let pass = 0; pass < 2; pass++) {
    for (const requirement of CONTRAST_REQUIREMENTS) {
      const fg = read(theme, requirement.foreground);
      const bg = read(theme, requirement.background);
      if (!fg || !bg || contrastRatio(fg, bg) >= requirement.minRatio) continue;
      const moveBackground = ADJUST_BACKGROUND.has(requirement.background);
      const token = moveBackground ? requirement.background : requirement.foreground;
      const from = moveBackground ? bg : fg;
      const to = ensureContrast(from, moveBackground ? fg : bg, requirement.minRatio);
      theme[token] = to;
      adjustments.push({ token, from, to });
    }
  }

  const checks = CONTRAST_REQUIREMENTS.map((requirement): ContrastCheck => {
    const fg = read(theme, requirement.foreground);
    const bg = read(theme, requirement.background);
    const ratio = fg && bg ? contrastRatio(fg, bg) : 0;
    return { ...requirement, ratio, passes: ratio >= requirement.minRatio };
  });

  return {
    definition: { ...definition, accent },
    // Every key of the Fluent base plus the aviation tokens is present: see the spread above.
    theme: theme as unknown as AviationTheme,
    report: { adjustments, checks, passes: checks.every((check) => check.passes) },
    map: definition.map ?? DEFAULT_MAP_TUNING[definition.mode],
  };
}

const cache = new Map<string, BuiltTheme>();

export const selectionDefinition = (selection: ThemeSelection): ThemeDefinition =>
  selection.kind === 'preset'
    ? PRESETS[selection.id]
    : customDefinition(selection.accent, selection.mode);

/** Builds (once) and returns the theme for a user selection. */
export function resolveTheme(selection: ThemeSelection): BuiltTheme {
  const definition = selectionDefinition(selection);
  const cached = cache.get(definition.id);
  if (cached) return cached;
  const built = buildTheme(definition);
  cache.set(definition.id, built);
  return built;
}

/** Convenience for tests, stories and the quick theme toggle. */
export const getTheme = (id: PresetId): AviationTheme => resolveTheme({ kind: 'preset', id }).theme;

/** Large text mode (docs/architecture/17 §6.3): every font size and line height × `factor`. */
export function scaleTypography<T extends Theme>(theme: T, factor: number): T {
  if (factor === 1) return theme;
  const scaled: T = { ...theme };
  for (const [key, value] of Object.entries(theme)) {
    if (!key.startsWith('fontSize') && !key.startsWith('lineHeight')) continue;
    const match = typeof value === 'string' ? /^(\d+(?:\.\d+)?)px$/.exec(value) : null;
    if (match?.[1])
      Object.assign(scaled, { [key]: `${String(Math.round(Number(match[1]) * factor))}px` });
  }
  return scaled;
}
