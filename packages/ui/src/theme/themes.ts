import {
  createDarkTheme,
  createLightTheme,
  type BrandVariants,
  type Theme,
} from '@fluentui/react-components';

export type ThemeId = 'day' | 'dark' | 'night';
export const THEME_IDS: readonly ThemeId[] = ['day', 'dark', 'night'];

/**
 * Aviation semantic tokens (docs/architecture/09-design-system.md §12.1). FluentProvider emits
 * every theme key as a CSS custom property, so these become `var(--avNormal)` etc.
 */
export interface AviationTokens {
  readonly avWarning: string;
  readonly avCaution: string;
  readonly avNormal: string;
  readonly avSelected: string;
  readonly avManaged: string;
  readonly avAdvisory: string;
  readonly avNeutral: string;
}

export type AviationTheme = Theme & AviationTokens;

/** Deep flight-deck blue brand ramp, used for Day and Dark. */
const flightDeckBrand: BrandVariants = {
  10: '#020306',
  20: '#0F1A2B',
  30: '#132A4A',
  40: '#153662',
  50: '#17437B',
  60: '#185095',
  70: '#1A5EAF',
  80: '#2A6CC2',
  90: '#4179CB',
  100: '#5687D3',
  110: '#6A95DA',
  120: '#7EA3E1',
  130: '#92B2E7',
  140: '#A6C0EE',
  150: '#BACFF4',
  160: '#CFDEF9',
};

/** Amber ramp for Night mode: preserves dark adaptation. */
const nightBrand: BrandVariants = {
  10: '#070302',
  20: '#1F110A',
  30: '#331A0E',
  40: '#452210',
  50: '#582A12',
  60: '#6C3313',
  70: '#803C14',
  80: '#954615',
  90: '#AA5016',
  100: '#BF5A17',
  110: '#CF6A26',
  120: '#D97C3D',
  130: '#E28F55',
  140: '#EAA26E',
  150: '#F1B588',
  160: '#F7C8A3',
};

const dayTokens: AviationTokens = {
  avWarning: '#D32F2F',
  avCaution: '#B26A00',
  avNormal: '#1B7F3B',
  avSelected: '#0277BD',
  avManaged: '#AD1457',
  avAdvisory: '#5E35B1',
  avNeutral: '#455A64',
};

const darkTokens: AviationTokens = {
  avWarning: '#FF4D4D',
  avCaution: '#FFB020',
  avNormal: '#3DDC84',
  avSelected: '#4FC3F7',
  avManaged: '#FF6EC7',
  avAdvisory: '#B39DDB',
  avNeutral: '#B0BEC5',
};

const nightTokens: AviationTokens = {
  avWarning: '#FF5A3C',
  avCaution: '#E08A1E',
  avNormal: '#8FBF3F',
  avSelected: '#6FA8C8',
  avManaged: '#C25B9B',
  avAdvisory: '#9C8AC4',
  avNeutral: '#8C7B70',
};

function nightTheme(): Theme {
  const base = createDarkTheme(nightBrand);
  return {
    ...base,
    colorNeutralBackground1: '#0A0605',
    colorNeutralBackground2: '#120B08',
    colorNeutralBackground3: '#1A100B',
    colorNeutralBackground4: '#22150E',
    colorNeutralForeground1: '#E8B48A',
    colorNeutralForeground2: '#C99A74',
    colorNeutralForeground3: '#A8805F',
    colorNeutralStroke1: '#4A2E1C',
  };
}

const themes: Readonly<Record<ThemeId, AviationTheme>> = {
  day: { ...createLightTheme(flightDeckBrand), ...dayTokens },
  dark: { ...createDarkTheme(flightDeckBrand), ...darkTokens },
  night: { ...nightTheme(), ...nightTokens },
};

export const getTheme = (id: ThemeId): AviationTheme => themes[id];

/** CSS variable references for the aviation tokens, for use in `makeStyles`. */
export const aviationVars: Readonly<Record<keyof AviationTokens, string>> = {
  avWarning: 'var(--avWarning)',
  avCaution: 'var(--avCaution)',
  avNormal: 'var(--avNormal)',
  avSelected: 'var(--avSelected)',
  avManaged: 'var(--avManaged)',
  avAdvisory: 'var(--avAdvisory)',
  avNeutral: 'var(--avNeutral)',
};
