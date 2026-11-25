import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

/** The guard's translucent red, mixed from the theme's warning red (no colour literal). */
const guardTint = `color-mix(in srgb, ${aviationVars.avWarning} 24%, transparent)`;

/**
 * The A320 FIRE pushbutton: a dark lens printed FIRE / PUSH, under a red translucent guard hinged
 * at the top with a locking tab at the bottom. The guard swings up when lifted.
 */
export const useFireHandleStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  title: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.1em',
    color: aviationVars.avPanelLegend,
  },
  /** The panel cut-out, framed in the panel's legend colour; the whole of it is the button. */
  housing: {
    position: 'relative',
    width: `calc(${touchTarget.critical} * 1.6)`,
    height: touchTarget.critical,
    // Room for the tab under the guard.
    marginBottom: tokens.spacingVerticalM,
    padding: tokens.spacingHorizontalXS,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avPanelLegend}`,
    borderRadius: tokens.borderRadiusSmall,
    backgroundColor: tokens.colorNeutralBackground1,
    cursor: 'pointer',
    perspective: '300px',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '3px' },
  },
  /** The pushbutton itself: dark, its legend engraved, red when the aircraft lights it. */
  lens: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.borderRadiusSmall,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: `inset 0 0 0 1px ${tokens.colorNeutralStroke1}`,
    color: tokens.colorNeutralForeground4,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, box-shadow',
      transitionDuration: tokens.durationFast,
    },
  },
  lensLit: {
    color: aviationVars.avWarning,
    textShadow: '0 0 8px currentColor',
    boxShadow: `inset 0 0 18px ${guardTint}`,
  },
  /** Released: the pushbutton stands proud of the panel. */
  released: { transform: 'translateY(-4px) scale(1.03)', boxShadow: tokens.shadow16 },
  fire: { fontSize: tokens.fontSizeHero700, lineHeight: '1', letterSpacing: '0.02em' },
  push: { fontSize: tokens.fontSizeBase300, letterSpacing: '0.08em' },
  /** The red guard: a thick frame over a translucent red window. */
  guard: {
    position: 'absolute',
    inset: '0',
    border: `5px solid ${aviationVars.avWarning}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: guardTint,
    transformOrigin: 'top center',
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, opacity',
      transitionDuration: tokens.durationNormal,
      transitionTimingFunction: tokens.curveDecelerateMid,
    },
  },
  /** Lifted: swung up on its hinge, seen as a red band standing above the pushbutton. */
  guardUp: {
    transform: 'translateY(-46%) scaleY(0.3)',
    '& > span:last-child': { opacity: 0 },
  },
  /** The hinge along the top edge. */
  hinge: {
    position: 'absolute',
    top: '-5px',
    left: '18%',
    right: '18%',
    height: '7px',
    borderRadius: tokens.borderRadiusSmall,
    backgroundColor: tokens.colorNeutralForeground4,
    boxShadow: `inset 0 0 0 2px ${tokens.colorNeutralBackground1}`,
  },
  /** The locking tab under the guard, with its hole. */
  tab: {
    position: 'absolute',
    bottom: '-16px',
    left: 'calc(50% - 13px)',
    width: '26px',
    height: '18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '0 0 13px 13px',
    backgroundColor: aviationVars.avWarning,
  },
  hole: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    backgroundColor: tokens.colorNeutralBackground1,
  },
  close: {
    border: 'none',
    background: 'none',
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase100,
    textDecoration: 'underline',
    cursor: 'pointer',
    minHeight: touchTarget.minimum,
  },
});
