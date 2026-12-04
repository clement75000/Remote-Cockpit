import { makeStyles, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars } from '../theme/themes';
import { touchTarget } from '../theme/sizing';

/** SVG viewBox of the dial; legend buttons are placed in the same coordinates, as percentages. */
export const VIEW = { width: 200, height: 150, cx: 100, cy: 98 } as const;
export const KNOB_RADIUS = 36;
export const TICK_RADIUS = { inner: 44, outer: 54 } as const;
export const LEGEND_RADIUS = 76;

/** Spring with a small overshoot: the knob settles into its detent. */
const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

const shake = {
  '0%, 100%': { transform: 'rotate(0deg)' },
  '20%, 60%': { transform: 'rotate(-6deg)' },
  '40%, 80%': { transform: 'rotate(6deg)' },
};

export const useRotaryStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  label: {
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground2,
  },
  labelFramed: {
    padding: `0 ${tokens.spacingHorizontalXS}`,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralForeground1}`,
    borderRadius: '2px',
    color: tokens.colorNeutralForeground1,
  },
  /**
   * The label pulled into the dial's empty top band (no legend printed there): ~20 % of the dial's
   * height, which is ¾ of its width (12rem, or 8.5rem compact). Above the dial, which follows it.
   */
  labelTucked: { position: 'relative', zIndex: 1, marginBottom: '-1.75rem' },
  labelTuckedCompact: { position: 'relative', zIndex: 1, marginBottom: '-1.25rem' },
  dial: {
    position: 'relative',
    width: 'min(100%, 12rem)',
    minWidth: '10rem',
    aspectRatio: `${String(VIEW.width)} / ${String(VIEW.height)}`,
  },
  /** Several knobs side by side in a narrow card (ADIRS 1, 3, 2): position keys stay 44 px apart. */
  dialCompact: { width: 'min(100%, 8.5rem)', minWidth: '8rem' },
  /** Two printed ends only (OFF / BRT): the end legends stay a touch target apart. */
  dialMini: { width: '6.5rem', minWidth: '6.5rem' },
  svg: { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' },
  tick: { stroke: tokens.colorNeutralStroke1, strokeWidth: 3, strokeLinecap: 'round' },
  tickActive: { stroke: aviationVars.avSelected, strokeWidth: 4 },
  knobHit: {
    position: 'absolute',
    borderRadius: '50%',
    cursor: 'grab',
    touchAction: 'none',
    ':active': { cursor: 'grabbing' },
  },
  knobDisabled: { cursor: 'not-allowed' },
  body: {
    fill: tokens.colorNeutralBackground3,
    stroke: tokens.colorNeutralStroke1,
    strokeWidth: 2,
  },
  /** Under a skirt knob the body is only its state outline (pending, failed), the skirt drawn beneath. */
  bodySkirt: { fill: 'none', stroke: 'none' },
  bodyPending: { stroke: aviationVars.avSelected, strokeDasharray: '6 5' },
  bodyFailed: { stroke: aviationVars.avCaution },
  /**
   * Panel relief (`--rc-relief`, set by a panel material; 0 elsewhere): the knurled skirt and the
   * lit dome of a real knob.
   */
  knurl: {
    fill: 'none',
    stroke: tokens.colorNeutralStroke2,
    strokeWidth: 3,
    strokeDasharray: '2 2.6',
    opacity: 'var(--rc-relief, 0)',
    pointerEvents: 'none',
  },
  dome: { opacity: 'var(--rc-relief, 0)', pointerEvents: 'none' },
  domeLight: { stopColor: tokens.colorNeutralForeground1, stopOpacity: 0.28 },
  domeShade: { stopColor: tokens.colorNeutralForeground1, stopOpacity: 0 },
  cap: { fill: tokens.colorNeutralBackground1, stroke: tokens.colorNeutralStroke2, strokeWidth: 1 },
  rotor: {
    transformBox: 'view-box',
    transitionProperty: 'transform',
    transitionDuration: '260ms',
    transitionTimingFunction: SPRING,
    '@media (prefers-reduced-motion: reduce)': { transitionDuration: '0ms' },
  },
  pointer: { stroke: tokens.colorNeutralForeground1, strokeWidth: 6, strokeLinecap: 'round' },
  ghost: {
    stroke: aviationVars.avSelected,
    strokeWidth: 4,
    strokeLinecap: 'round',
    strokeDasharray: '4 4',
    opacity: 0.8,
  },
  shake: {
    animationName: shake,
    animationDuration: '360ms',
    animationTimingFunction: 'ease-in-out',
    transformBox: 'view-box',
    '@media (prefers-reduced-motion: reduce)': { animationName: 'none' },
  },
  legend: {
    position: 'absolute',
    transform: 'translate(-50%, -50%)',
    minWidth: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalXS,
    border: `${tokens.strokeWidthThin} solid transparent`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: 'transparent',
    color: tokens.colorNeutralForeground3,
    fontFamily: tokens.fontFamilyBase,
    // 14 px: the smallest printed text on a flight-deck page (docs/architecture/17 §6.3).
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    transitionProperty: 'color',
    transitionDuration: '200ms',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '1px' },
    ':disabled': { cursor: 'not-allowed', opacity: 0.5 },
  },
  legendUnprinted: {
    opacity: 0,
    pointerEvents: 'none',
    minWidth: 0,
    minHeight: 0,
    width: '1px',
    height: '1px',
    padding: 0,
    overflow: 'hidden',
  },
  legendActive: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightBold },
  legendTarget: {
    ...shorthands.borderColor(aviationVars.avSelected),
    ...shorthands.borderStyle('dashed'),
  },
});
