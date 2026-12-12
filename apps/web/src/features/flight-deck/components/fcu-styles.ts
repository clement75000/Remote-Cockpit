import { makeStyles, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

/** Look of the FCU v2 (docs/architecture/17-pilot-ux-redesign.md §8.2). */
export const useFcuStyles = makeStyles({
  window: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    minWidth: 0,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusLarge,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  // The window border carries the command's fate; the words are on the status line.
  pending: {
    ...shorthands.borderColor(aviationVars.avSelected),
    '@media (prefers-reduced-motion: no-preference)': {
      animationName: { '0%': { opacity: 1 }, '50%': { opacity: 0.7 }, '100%': { opacity: 1 } },
      animationDuration: '900ms',
      animationIterationCount: 'infinite',
    },
  },
  failed: { ...shorthands.borderColor(aviationVars.avCaution) },
  /** Mode legends, printed on the LCD in its amber; the mode not in use stays unlit. */
  legends: {
    display: 'flex',
    gap: tokens.spacingHorizontalM,
    margin: 0,
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    color: aviationVars.avDisplay,
  },
  legendUnlit: { opacity: 0.3 },
  /** The LCD: black glass under the bezel, legends above the digits, as on the glareshield. */
  well: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingVerticalXS,
    minHeight: '80px',
    paddingBlock: tokens.spacingVerticalS,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusSmall,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: `inset 0 2px 8px ${tokens.colorNeutralShadowKeyDarker}`,
  },
  /** Digits and the managed dot, in the LCD's amber (selected and managed alike, as on the FCU). */
  readout: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.18em',
    maxWidth: '100%',
    fontSize: tokens.fontSizeHero900,
    lineHeight: 1,
    color: aviationVars.avDisplay,
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '4px' },
  },
  /** The window a finger turns the knob on: a vertical drag is the knob's, not the page's. */
  turnable: {
    touchAction: 'pan-x',
    userSelect: 'none',
    cursor: 'ns-resize',
  },
  /** A single LCD whose digits size from its own width (the QNH window). */
  fluidWell: { containerType: 'inline-size' },
  /**
   * The glareshield's digits fill the glass, as on the FCU. Sized from the screen, not each
   * window, so all four windows (and their keys below) stay level.
   */
  readoutFluid: {
    fontSize: `clamp(${tokens.fontSizeHero900}, 4.2vw, ${tokens.fontSizeHero1000})`,
  },
  readoutCompact: {
    fontSize: tokens.fontSizeHero700,
    // Four tiles on a 360 px phone beside the rail: five digits must fit a quarter of it.
    '@media (max-width: 419px)': { fontSize: tokens.fontSizeBase600 },
  },
  /** The managed dot: a lit amber disc beside the dashes or the value. */
  dot: {
    width: '0.34em',
    height: '0.34em',
    flexShrink: 0,
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: aviationVars.avDisplay,
    boxShadow: `0 0 0.12em ${aviationVars.avDisplay}`,
  },
  /** One line, whatever the width: shrinks with the screen down to the small text size. */
  actual: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: `clamp(${tokens.fontSizeBase200}, 1.45vw, ${tokens.fontSizeBase400})`,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    fontVariantNumeric: 'tabular-nums',
    color: tokens.colorNeutralForeground2,
    textAlign: 'center',
  },
  stepRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(0, 1fr))',
    gap: tokens.spacingHorizontalS,
  },
  knob: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '2px',
    minWidth: 0,
    minHeight: touchTarget.flightControl,
    justifyContent: 'center',
    paddingInline: tokens.spacingHorizontalS,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightBold,
    cursor: 'pointer',
    touchAction: 'manipulation',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  hint: {
    fontSize: tokens.fontSizeBase100,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground3,
  },
  compact: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    minHeight: touchTarget.critical,
    padding: tokens.spacingHorizontalXS,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    borderTopWidth: '4px',
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground1,
    cursor: 'pointer',
    touchAction: 'manipulation',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  compactActive: {
    backgroundColor: tokens.colorNeutralBackground4,
    borderTopColor: aviationVars.avSelected,
  },
});
