import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

const raised = [
  `0 0 0 3px ${tokens.colorNeutralBackground3}`,
  `0 2px 4px 3px ${tokens.colorNeutralShadowKey}`,
  `inset 0 1px 0 ${tokens.colorNeutralStroke2}`,
  `inset 0 -3px 4px ${tokens.colorNeutralShadowAmbient}`,
].join(', ');
const pressed = [
  `0 0 0 3px ${tokens.colorNeutralBackground3}`,
  `inset 0 2px 4px ${tokens.colorNeutralShadowAmbient}`,
].join(', ');

const useStyles = makeStyles({
  /**
   * The touch target: as tall as the caller makes it (stretched level with the frequency
   * windows), never below the touch floor. The visible key sits inside it, a little shorter.
   */
  hit: {
    // Flex, not grid: the face's percentage height resolves against the stretched button.
    display: 'flex',
    alignItems: 'center',
    width: touchTarget.flightControl,
    minHeight: touchTarget.minimum,
    padding: 0,
    flexShrink: 0,
    border: 'none',
    background: 'none',
    color: aviationVars.avNormal,
    cursor: 'pointer',
    touchAction: 'manipulation',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  /** The RMP transfer key's face: a black push button in a raised bezel. */
  face: {
    display: 'grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    width: '100%',
    height: '78%',
    borderRadius: tokens.borderRadiusSmall,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: raised,
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, box-shadow',
      transitionDuration: tokens.durationUltraFast,
    },
  },
  facePressed: {
    ':active > span': { transform: 'translateY(1px) scale(0.95)', boxShadow: pressed },
  },
  /** The lit double arrow, scaled with the key's height, glowing like the backlit legend. */
  arrow: {
    height: '58%',
    width: 'auto',
    filter: 'drop-shadow(0 0 2px currentColor) drop-shadow(0 0 5px currentColor)',
  },
});

export interface TransferKeyProps {
  /** Spoken name, e.g. "Transfer VHF 1: swap active and standby". */
  readonly name: string;
  readonly onPress: () => void;
  readonly className?: string;
}

/** The RMP's frequency transfer key: a black key with its green double arrow lit. */
export function TransferKey({ name, onPress, className }: TransferKeyProps) {
  const styles = useStyles();
  return (
    <button
      type="button"
      className={mergeClasses(styles.hit, styles.facePressed, className)}
      aria-label={name}
      onClick={onPress}
    >
      <span className={styles.face}>
        <svg className={styles.arrow} viewBox="0 0 40 24" aria-hidden="true" focusable="false">
          <polygon
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            points="2,12 14,2 14,8.5 26,8.5 26,2 38,12 26,22 26,15.5 14,15.5 14,22"
          />
        </svg>
      </span>
    </button>
  );
}
