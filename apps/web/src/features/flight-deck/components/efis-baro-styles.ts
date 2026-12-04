import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

/** Look of the EFIS baro block: QNH window, unit knob and the PULL STD knob between − and +. */
export const useBaroStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, minWidth: 0 },
  /** The QNH window (or its entry) with the inHg / hPa knob beside it. */
  top: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
  },
  legend: { justifyContent: 'center' },
  /** The window is the touch target that opens the QNH entry. */
  window: {
    position: 'relative',
    paddingTop: tokens.spacingVerticalS,
    paddingBottom: tokens.spacingVerticalS,
  },
  well: { minHeight: '56px' },
  /** Four digits across the QNH glass: sized from its width, as the FCU windows are. */
  digits: { fontSize: `clamp(${tokens.fontSizeHero700}, 30cqi, ${tokens.fontSizeHero900})` },
  open: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    border: 'none',
    padding: 0,
    borderRadius: tokens.borderRadiusLarge,
    background: 'none',
    cursor: 'text',
    touchAction: 'manipulation',
    ':disabled': { cursor: 'not-allowed' },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  /**
   * SIM QNH in the free space on the left, then −, the PULL STD knob, +: the knob turns by the keys
   * and pulls / pushes by a tap. The outer columns share the spare width, so the knob stays centred.
   */
  knobRow: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto auto auto minmax(0, 1fr)',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
  },
  /** The baro knob with "PULL STD" on its face; pulled out (STD) it sits proud of the bezel. */
  knob: {
    width: touchTarget.flightControl,
    height: touchTarget.flightControl,
    minWidth: '64px',
    minHeight: '64px',
    padding: 0,
    borderRadius: '50%',
    border: `${tokens.strokeWidthThicker} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    boxShadow: `inset 0 -3px 6px ${tokens.colorNeutralShadowAmbient}`,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    lineHeight: tokens.lineHeightBase300,
    cursor: 'pointer',
    touchAction: 'manipulation',
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, box-shadow',
      transitionDuration: tokens.durationFast,
    },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  pulled: {
    transform: 'scale(1.06)',
    boxShadow: `0 4px 8px ${tokens.colorNeutralShadowKey}, inset 0 -3px 6px ${tokens.colorNeutralShadowAmbient}`,
  },
});
