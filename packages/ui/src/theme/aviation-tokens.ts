/**
 * Aviation semantic tokens (docs/architecture/09-design-system.md §12.1). Their *meaning* is fixed
 * by flight-deck convention (amber = caution, magenta = managed …), so user themes cannot recolour
 * them freely: the theme builder only adjusts their lightness until they are readable on the
 * theme's surfaces.
 */
export interface AviationTokens {
  readonly avWarning: string;
  readonly avCaution: string;
  readonly avNormal: string;
  readonly avSelected: string;
  readonly avManaged: string;
  readonly avAdvisory: string;
  readonly avNeutral: string;
  /** Taxiway centrelines and taxiway signs (ICAO Annex 14: taxiway markings are yellow). */
  readonly avTaxiway: string;
  /** Lettering printed on the overhead panel (e.g. "1 BAT 2"). Decorative replica, no status meaning. */
  readonly avPanelLegend: string;
  /** Digits of the panel's segment displays (e.g. the BAT voltmeters). No status meaning. */
  readonly avDisplay: string;
}

export const AVIATION_TOKEN_KEYS: readonly (keyof AviationTokens)[] = [
  'avWarning',
  'avCaution',
  'avNormal',
  'avSelected',
  'avManaged',
  'avAdvisory',
  'avNeutral',
  'avTaxiway',
  'avPanelLegend',
  'avDisplay',
];

/** CSS variable references for `makeStyles`. FluentProvider emits every theme key as a variable. */
export const aviationVars: Readonly<Record<keyof AviationTokens, string>> = {
  avWarning: 'var(--avWarning)',
  avCaution: 'var(--avCaution)',
  avNormal: 'var(--avNormal)',
  avSelected: 'var(--avSelected)',
  avManaged: 'var(--avManaged)',
  avAdvisory: 'var(--avAdvisory)',
  avNeutral: 'var(--avNeutral)',
  avTaxiway: 'var(--avTaxiway)',
  avPanelLegend: 'var(--avPanelLegend)',
  avDisplay: 'var(--avDisplay)',
};

/** Base palettes per surface lightness. Starting points: the builder enforces contrast. */
export const AVIATION_PALETTES = {
  light: {
    avWarning: '#D32F2F',
    avCaution: '#B26A00',
    avNormal: '#1B7F3B',
    avSelected: '#0277BD',
    avManaged: '#AD1457',
    avAdvisory: '#5E35B1',
    avNeutral: '#455A64',
    avTaxiway: '#8A6A00',
    avPanelLegend: '#8A4B2A',
    avDisplay: '#8A4E00',
  },
  dark: {
    avWarning: '#FF4D4D',
    avCaution: '#FFB020',
    avNormal: '#3DDC84',
    avSelected: '#4FC3F7',
    avManaged: '#FF6EC7',
    avAdvisory: '#B39DDB',
    avNeutral: '#B0BEC5',
    avTaxiway: '#FFD54F',
    avPanelLegend: '#E0A07C',
    avDisplay: '#FF9A24',
  },
  /**
   * Okabe-Ito based, for red-green colour blindness: engaged is a bluish green, warning a
   * vermilion, selected a sky blue and managed a reddish purple, which stay apart under
   * deuteranopia and protanopia (checked in theme.test.ts).
   */
  cvd: {
    avWarning: '#FF6A3D',
    avCaution: '#F0B020',
    avNormal: '#1FC79A',
    avSelected: '#56B4E9',
    avManaged: '#CC79A7',
    avAdvisory: '#B39DDB',
    avNeutral: '#B0BEC5',
    avTaxiway: '#F0E442',
    avPanelLegend: '#E0A07C',
    avDisplay: '#FF9A24',
  },
  /** Red-shifted for dark adaptation. */
  night: {
    avWarning: '#FF5A3C',
    avCaution: '#E08A1E',
    avNormal: '#8FBF3F',
    avSelected: '#6FA8C8',
    avManaged: '#C25B9B',
    avAdvisory: '#9C8AC4',
    avNeutral: '#8C7B70',
    avTaxiway: '#C9A227',
    avPanelLegend: '#B07A5A',
    avDisplay: '#D9801E',
  },
} as const satisfies Record<string, AviationTokens>;
