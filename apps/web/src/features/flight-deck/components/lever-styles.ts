import { makeStyles, tokens } from '@fluentui/react-components';

/** A bat-handle lever seen from above in its round bezel, thrown left, right or end-on. */
export const useLeverStyles = makeStyles({
  ring: {
    position: 'absolute',
    inset: '5px',
    borderRadius: '50%',
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: `inset 0 2px 4px ${tokens.colorNeutralShadowAmbient}`,
  },
  lever: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '30px',
    height: '12px',
    marginLeft: '-15px',
    marginTop: '-6px',
    borderRadius: '6px',
    backgroundColor: tokens.colorNeutralForeground3,
    boxShadow: `inset 0 -2px 0 ${tokens.colorNeutralStroke1}`,
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform',
      transitionDuration: tokens.durationFast,
    },
  },
  left: { transform: 'translateX(-12px)' },
  mid: { width: '14px', marginLeft: '-7px', height: '14px', marginTop: '-7px' },
  right: { transform: 'translateX(12px)' },
});
