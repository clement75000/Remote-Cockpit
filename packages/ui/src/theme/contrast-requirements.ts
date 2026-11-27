import { AVIATION_TOKEN_KEYS, type AviationTokens } from './aviation-tokens';
import type { Theme } from '@fluentui/react-components';

export type ThemeTokenKey = keyof Theme | keyof AviationTokens;

/** WCAG 2.2: 4.5:1 for text (1.4.3), 3:1 for UI components and graphics (1.4.11). */
export const TEXT_CONTRAST = 4.5;
export const NON_TEXT_CONTRAST = 3;

export interface ContrastRequirement {
  readonly foreground: ThemeTokenKey;
  readonly background: ThemeTokenKey;
  readonly minRatio: number;
  readonly purpose: string;
}

const SURFACES = [
  'colorNeutralBackground1',
  'colorNeutralBackground2',
  'colorNeutralBackground3',
] as const satisfies readonly ThemeTokenKey[];

const textOn = (
  foreground: ThemeTokenKey,
  surfaces: readonly ThemeTokenKey[],
  purpose: string,
): ContrastRequirement[] =>
  surfaces.map((background) => ({ foreground, background, minRatio: TEXT_CONTRAST, purpose }));

/**
 * Every colour pairing the UI relies on. `buildTheme` adjusts the foreground side until each one
 * passes, and the theme test suite asserts them for every preset and many custom accents.
 * Add a pair here whenever a component starts combining two tokens in a new way.
 */
export const CONTRAST_REQUIREMENTS: readonly ContrastRequirement[] = [
  ...textOn('colorNeutralForeground1', [...SURFACES, 'colorNeutralBackground4'], 'Primary text'),
  ...textOn('colorNeutralForeground2', SURFACES, 'Secondary text'),
  ...textOn('colorNeutralForeground3', SURFACES, 'Labels and captions'),
  ...textOn('colorBrandForeground1', ['colorNeutralBackground1'], 'Brand text and links'),
  ...textOn(
    'colorNeutralForegroundOnBrand',
    ['colorBrandBackground', 'colorBrandBackgroundHover', 'colorBrandBackgroundPressed'],
    'Text on primary buttons',
  ),
  ...AVIATION_TOKEN_KEYS.flatMap((token) =>
    textOn(token, SURFACES, 'Aviation status colour (also used as text)'),
  ),
  {
    foreground: 'colorNeutralStrokeAccessible',
    background: 'colorNeutralBackground1',
    minRatio: NON_TEXT_CONTRAST,
    purpose: 'Input and control borders',
  },
  ...textOn('colorPaletteRoyalBlueForeground2', SURFACES, 'F-PLN SID legs (no status meaning)'),
  ...textOn('colorPaletteTealForeground2', SURFACES, 'F-PLN STAR legs (no status meaning)'),
];
