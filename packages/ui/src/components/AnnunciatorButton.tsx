import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars } from '../theme/themes';
import { touchTarget } from '../theme/sizing';

/**
 * Lighted pushbutton state, read back from the aircraft (docs/architecture/09-design-system.md §12.4).
 * `pending` = command sent, awaiting read-back; `failed` = no read-back; `fault` = system fault.
 */
export type AnnunciatorState = 'off' | 'on' | 'pending' | 'failed' | 'fault';

export interface AnnunciatorButtonProps {
  /** Panel legend, e.g. "AP1". */
  readonly label: string;
  readonly state: AnnunciatorState;
  readonly onPress: () => void;
  /** Spoken name, e.g. "Autopilot 1". Defaults to the label. */
  readonly accessibleName?: string;
  readonly disabled?: boolean;
  /**
   * Read-back of the system, shown by the light bar whatever the command state, so a pending or
   * failed command never hides the real state. Defaults to `state === 'on'`.
   */
  readonly lit?: boolean;
}

const STATE_DESCRIPTION: Readonly<Record<AnnunciatorState, string>> = {
  off: 'off',
  on: 'engaged',
  pending: 'pending confirmation',
  failed: 'command not confirmed',
  fault: 'fault',
};

const useStyles = makeStyles({
  root: {
    minWidth: touchTarget.flightControl,
    minHeight: touchTarget.flightControl,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingVerticalXS,
    padding: tokens.spacingVerticalS,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    cursor: 'pointer',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    ':disabled': { cursor: 'not-allowed', opacity: 0.5 },
  },
  bar: { width: '70%', height: '6px', borderRadius: '2px', backgroundColor: 'transparent' },
  barOn: { backgroundColor: aviationVars.avNormal },
  barFault: { backgroundColor: aviationVars.avCaution },
  pending: {
    ...shorthands.borderColor(aviationVars.avSelected),
    '@media (prefers-reduced-motion: no-preference)': {
      animationName: { '0%': { opacity: 1 }, '50%': { opacity: 0.55 }, '100%': { opacity: 1 } },
      animationDuration: '900ms',
      animationIterationCount: 'infinite',
    },
  },
  failed: { ...shorthands.borderColor(aviationVars.avCaution), color: aviationVars.avCaution },
});

export function AnnunciatorButton(props: AnnunciatorButtonProps) {
  const { label, state, onPress, accessibleName = label, disabled = false } = props;
  const lit = props.lit ?? state === 'on';
  const styles = useStyles();
  const barClass = mergeClasses(
    styles.bar,
    lit && state !== 'fault' && styles.barOn,
    state === 'fault' && styles.barFault,
  );
  // With an explicit read-back, a pending or failed command is announced next to the real state.
  const description =
    props.lit === undefined || state === 'on' || state === 'off'
      ? STATE_DESCRIPTION[state]
      : `${lit ? 'engaged' : 'off'}, ${STATE_DESCRIPTION[state]}`;

  return (
    <button
      type="button"
      className={mergeClasses(
        styles.root,
        state === 'pending' && styles.pending,
        state === 'failed' && styles.failed,
      )}
      aria-label={`${accessibleName}, ${description}`}
      aria-pressed={lit}
      aria-busy={state === 'pending'}
      disabled={disabled}
      onClick={onPress}
    >
      <span>{label}</span>
      <span className={barClass} data-testid="annunciator-bar" aria-hidden="true" />
    </button>
  );
}
