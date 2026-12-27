import { AVIATION_PALETTES, type AviationTokens } from './aviation-tokens';

export type ThemeMode = 'light' | 'dark';

/** Neutral surface/foreground tokens a definition may override (e.g. Night's red-shifted greys). */
export const NEUTRAL_OVERRIDE_KEYS = [
  'colorNeutralBackground1',
  'colorNeutralBackground2',
  'colorNeutralBackground3',
  'colorNeutralBackground4',
  'colorNeutralForeground1',
  'colorNeutralForeground2',
  'colorNeutralForeground3',
  'colorNeutralStroke1',
] as const;
export type NeutralOverrideKey = (typeof NEUTRAL_OVERRIDE_KEYS)[number];

/**
 * How raster base-map tiles are toned to sit in the theme (MapLibre raster paint). Bright map
 * tiles under a dark theme would dazzle, and under Night would ruin dark adaptation.
 */
export interface MapRasterTuning {
  /** 0..1: caps tile brightness. */
  readonly brightnessMax: number;
  /** -1..1: -1 is greyscale. */
  readonly saturation: number;
  /** -1..1. */
  readonly contrast: number;
  /** Hill shading on terrain. */
  readonly relief: ReliefTuning;
}

/**
 * Light and shade of the terrain. Greys, even in Night: a tinted slope could be read as a terrain
 * warning display, where red, amber and green tell the height below the aircraft.
 */
export interface ReliefTuning {
  /** 0..1. */
  readonly strength: number;
  readonly light: string;
  readonly shade: string;
}

export const DEFAULT_MAP_TUNING: Readonly<Record<ThemeMode, MapRasterTuning>> = {
  light: {
    brightnessMax: 1,
    saturation: 0,
    contrast: 0,
    relief: { strength: 0.35, light: '#FFFFFF', shade: '#2E3236' },
  },
  dark: {
    brightnessMax: 0.55,
    saturation: -0.35,
    contrast: 0.05,
    relief: { strength: 0.35, light: '#A7ADB3', shade: '#050607' },
  },
};

/**
 * Everything a theme is made of. A handful of inputs; the builder derives the ~400 Fluent tokens
 * and the aviation tokens from them, then enforces contrast (see `buildTheme`).
 */
export interface ThemeDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly mode: ThemeMode;
  /** Any sRGB hex colour. A 16-step OKLCH ramp is generated from it. */
  readonly accent: string;
  readonly aviation: AviationTokens;
  readonly neutrals?: Readonly<Partial<Record<NeutralOverrideKey, string>>>;
  /** Defaults to `DEFAULT_MAP_TUNING[mode]`. */
  readonly map?: MapRasterTuning;
}

export type PresetId = 'day' | 'dark' | 'night' | 'glass' | 'high-contrast' | 'cvd';

export const PRESETS: Readonly<Record<PresetId, ThemeDefinition>> = {
  day: {
    id: 'day',
    name: 'Day',
    description: 'Light surfaces for bright rooms and daylight.',
    mode: 'light',
    accent: '#1A5EAF',
    aviation: AVIATION_PALETTES.light,
  },
  dark: {
    id: 'dark',
    name: 'Dark',
    description: 'Default flight-deck look for dim rooms: no pure black, no pure white.',
    mode: 'dark',
    accent: '#1A5EAF',
    aviation: AVIATION_PALETTES.dark,
    // docs/architecture/17 §6.2: surfaces step up in lightness (elevation without shadows) and
    // the foreground stays below white to cut glare.
    neutrals: {
      colorNeutralBackground1: '#12161A',
      colorNeutralBackground2: '#191E23',
      colorNeutralBackground3: '#222930',
      colorNeutralBackground4: '#2C343C',
      colorNeutralForeground1: '#E2E7EB',
      colorNeutralForeground2: '#C3CBD2',
      colorNeutralForeground3: '#A9B3BC',
      colorNeutralStroke1: '#4A5562',
    },
  },
  night: {
    id: 'night',
    name: 'Night',
    description: 'Red-shifted, very dark: preserves night vision on a dark flight deck.',
    mode: 'dark',
    accent: '#BF5A17',
    aviation: AVIATION_PALETTES.night,
    map: {
      brightnessMax: 0.3,
      saturation: -0.9,
      contrast: 0,
      relief: { strength: 0.35, light: '#5C5854', shade: '#040303' },
    },
    neutrals: {
      colorNeutralBackground1: '#0A0605',
      colorNeutralBackground2: '#120B08',
      colorNeutralBackground3: '#1A100B',
      colorNeutralBackground4: '#22150E',
      colorNeutralForeground1: '#E8B48A',
      colorNeutralForeground2: '#C99A74',
      colorNeutralForeground3: '#A8805F',
      colorNeutralStroke1: '#4A2E1C',
    },
  },
  glass: {
    id: 'glass',
    name: 'Glass cockpit',
    description: 'Deep blue-black with a cyan accent, like modern displays.',
    mode: 'dark',
    accent: '#00A6C8',
    aviation: AVIATION_PALETTES.dark,
    neutrals: {
      colorNeutralBackground1: '#05090F',
      colorNeutralBackground2: '#0A111B',
      colorNeutralBackground3: '#111A26',
      colorNeutralBackground4: '#182332',
    },
  },
  cvd: {
    id: 'cvd',
    name: 'Colour-blind safe',
    description:
      'Dark, with aviation colours from the Okabe-Ito palette: told apart with red-green colour blindness.',
    mode: 'dark',
    accent: '#1A5EAF',
    aviation: AVIATION_PALETTES.cvd,
    neutrals: {
      colorNeutralBackground1: '#12161A',
      colorNeutralBackground2: '#191E23',
      colorNeutralBackground3: '#222930',
      colorNeutralBackground4: '#2C343C',
      colorNeutralForeground1: '#E2E7EB',
      colorNeutralForeground2: '#C3CBD2',
      colorNeutralForeground3: '#A9B3BC',
      colorNeutralStroke1: '#4A5562',
    },
  },
  'high-contrast': {
    id: 'high-contrast',
    name: 'High contrast',
    description: 'Pure black and white surfaces with maximum legibility.',
    mode: 'dark',
    accent: '#4FC3F7',
    aviation: AVIATION_PALETTES.dark,
    map: {
      brightnessMax: 0.5,
      saturation: -1,
      contrast: 0.25,
      relief: { strength: 0.45, light: '#C8C8C8', shade: '#000000' },
    },
    neutrals: {
      colorNeutralBackground1: '#000000',
      colorNeutralBackground2: '#000000',
      colorNeutralBackground3: '#0D0D0D',
      colorNeutralBackground4: '#1A1A1A',
      colorNeutralForeground1: '#FFFFFF',
      colorNeutralForeground2: '#FFFFFF',
      colorNeutralForeground3: '#E0E0E0',
      colorNeutralStroke1: '#FFFFFF',
    },
  },
};

export const PRESET_IDS = Object.keys(PRESETS) as readonly PresetId[];

export const isPresetId = (value: unknown): value is PresetId =>
  typeof value === 'string' && Object.hasOwn(PRESETS, value);

/** A user-made theme: just an accent and a light/dark base. */
export function customDefinition(accent: string, mode: ThemeMode): ThemeDefinition {
  return {
    id: `custom-${mode}-${accent.toUpperCase()}`,
    name: 'Custom',
    description: 'Your accent colour, adjusted for readability.',
    mode,
    accent,
    aviation: mode === 'light' ? AVIATION_PALETTES.light : AVIATION_PALETTES.dark,
  };
}
