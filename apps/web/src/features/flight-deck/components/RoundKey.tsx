import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

const bezel = (ring: string) =>
  `inset 0 0 0 ${ring} ${tokens.colorNeutralBackground3}, inset 0 3px 6px ${tokens.colorNeutralShadowAmbient}`;
const pressed = (ring: string) =>
  `inset 0 0 0 ${ring} ${tokens.colorNeutralBackground3}, inset 0 1px 2px ${tokens.colorNeutralShadowAmbient}`;

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  legend: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
  /** A round black push button in its bezel; the whole circle is the touch target. */
  key: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    padding: 0,
    borderRadius: '50%',
    border: `${tokens.strokeWidthThicker} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: bezel('5px'),
    cursor: 'pointer',
    touchAction: 'manipulation',
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, box-shadow',
      transitionDuration: tokens.durationUltraFast,
    },
    ':active': { transform: 'scale(0.92)', boxShadow: pressed('6px') },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    position: 'relative',
    // On a panel material (`--rc-relief`): the key's lit dome, inside its bezel.
    '::after': {
      content: '""',
      position: 'absolute',
      inset: '5px',
      borderRadius: '50%',
      backgroundImage: `radial-gradient(circle at 38% 30%, color-mix(in srgb, ${tokens.colorNeutralForeground1} 26%, transparent), transparent 65%)`,
      opacity: 'var(--rc-relief, 0)',
      pointerEvents: 'none',
    },
  },
  /** CALLS: larger keys, as on the overhead. */
  large: {
    width: touchTarget.standard,
    height: touchTarget.standard,
    boxShadow: bezel('7px'),
    ':active': { transform: 'scale(0.92)', boxShadow: pressed('8px') },
  },
  /** Held in (read back from the aircraft). */
  held: { transform: 'scale(0.92)', boxShadow: pressed('8px') },
});

export interface RoundKeyProps {
  /** Printed on the panel above the key, e.g. "TEST", "MECH". */
  readonly legend: string;
  /** Spoken name, e.g. "Engine 1 fire test". */
  readonly name: string;
  readonly onPress: () => void;
  readonly size?: 'small' | 'large';
  /** The key is held in, as read back from the aircraft (momentary CALLS). */
  readonly held?: boolean;
}

/** A round black momentary push button with its legend printed above (FIRE TEST, CALLS). */
export function RoundKey({ legend, name, onPress, size = 'small', held = false }: RoundKeyProps) {
  const styles = useStyles();
  return (
    <span className={styles.root}>
      <span className={styles.legend} aria-hidden="true">
        {legend}
      </span>
      <button
        type="button"
        className={mergeClasses(styles.key, size === 'large' && styles.large, held && styles.held)}
        aria-label={name}
        aria-pressed={held}
        onClick={onPress}
      />
    </span>
  );
}
