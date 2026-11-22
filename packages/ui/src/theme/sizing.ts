import { makeStaticStyles } from '@fluentui/react-components';

/**
 * Touch target sizes (NFR-05, docs/architecture/17-pilot-ux-redesign.md §6.4), per density mode.
 * `minimum` is the absolute floor, `standard` the default for keys, rows and map buttons,
 * `flightControl` every flight-deck control, `critical` AP1/AP2/A/THR/LOC/APPR and the checklist
 * CHECK key.
 */
export type Density = 'comfortable' | 'compact' | 'cockpit';

export const DENSITIES: readonly Density[] = ['comfortable', 'compact', 'cockpit'];

export const isDensity = (value: unknown): value is Density =>
  typeof value === 'string' && (DENSITIES as readonly string[]).includes(value);

/** Pixel sizes per density: `compact` for mouse use, `cockpit` (+25 %) for mounted touchscreens. */
export const TOUCH_TARGET_PX: Readonly<
  Record<Density, Readonly<Record<'minimum' | 'standard' | 'flightControl' | 'critical', number>>>
> = {
  comfortable: { minimum: 44, standard: 56, flightControl: 64, critical: 72 },
  compact: { minimum: 40, standard: 48, flightControl: 56, critical: 64 },
  cockpit: { minimum: 56, standard: 70, flightControl: 80, critical: 90 },
};

const VARIABLE = {
  minimum: '--rc-target-minimum',
  standard: '--rc-target-standard',
  flightControl: '--rc-target-control',
  critical: '--rc-target-critical',
} as const;

const px = (value: number) => `${String(value)}px`;

/**
 * CSS variable references for `makeStyles`. The density is a `data-density` attribute on the
 * document root (`useDensityStyles` declares the variables), so components need no props.
 */
export const touchTarget = {
  minimum: `var(${VARIABLE.minimum}, ${px(TOUCH_TARGET_PX.comfortable.minimum)})`,
  standard: `var(${VARIABLE.standard}, ${px(TOUCH_TARGET_PX.comfortable.standard)})`,
  flightControl: `var(${VARIABLE.flightControl}, ${px(TOUCH_TARGET_PX.comfortable.flightControl)})`,
  critical: `var(${VARIABLE.critical}, ${px(TOUCH_TARGET_PX.comfortable.critical)})`,
  gap: '8px',
} as const;

const declarations = (density: Density): string => {
  const sizes = TOUCH_TARGET_PX[density];
  return [
    `${VARIABLE.minimum}:${px(sizes.minimum)}`,
    `${VARIABLE.standard}:${px(sizes.standard)}`,
    `${VARIABLE.flightControl}:${px(sizes.flightControl)}`,
    `${VARIABLE.critical}:${px(sizes.critical)}`,
  ].join(';');
};

/** CSS declaring the touch-target variables for each density (exported for tests). */
export const DENSITY_CSS = [
  `:root{${declarations('comfortable')}}`,
  `:root[data-density="compact"]{${declarations('compact')}}`,
  `:root[data-density="cockpit"]{${declarations('cockpit')}}`,
].join('');

/** Declares the touch-target variables for each density; call once at the app root. */
export const useDensityStyles = makeStaticStyles(DENSITY_CSS);
