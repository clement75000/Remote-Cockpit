import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars } from '../theme/themes';
import { touchTarget } from '../theme/sizing';
import { useSettleFlash } from './settle-flash';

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
  /**
   * Armed, not active (e.g. A/THR armed): the bar is a cyan outline instead of a green fill and
   * the button reads "armed", so armed is never mistaken for active (docs/architecture/17 §8.2).
   */
  readonly armed?: boolean;
  /** Second legend line under the label, e.g. "ACTIVE" / "ARMED". */
  readonly legend?: string;
  /** `critical` (72 px) for AP1, AP2, A/THR, LOC, APPR; `control` (64 px) otherwise. */
  readonly size?: 'control' | 'critical';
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
  barArmed: {
    backgroundColor: 'transparent',
    outline: `2px solid ${aviationVars.avSelected}`,
    outlineOffset: '-2px',
  },
  critical: { minWidth: touchTarget.critical, minHeight: touchTarget.critical },
  legend: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase100,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
  },
  legendActive: { color: aviationVars.avNormal },
  legendArmed: { color: aviationVars.avSelected },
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
  const armed = props.armed ?? false;
  const lit = props.lit ?? state === 'on';
  const styles = useStyles();
  const flash = useSettleFlash(state === 'pending', state === 'failed');
  const barClass = mergeClasses(
    styles.bar,
    lit && !armed && state !== 'fault' && styles.barOn,
    lit && armed && state !== 'fault' && styles.barArmed,
    state === 'fault' && styles.barFault,
  );
  // With an explicit read-back, a pending or failed command is announced next to the real state.
  const readBack = lit ? (armed ? 'armed' : 'engaged') : 'off';
  const description =
    props.lit === undefined
      ? state === 'on' && armed
        ? 'armed'
        : STATE_DESCRIPTION[state]
      : state === 'on' || state === 'off'
        ? readBack
        : `${readBack}, ${STATE_DESCRIPTION[state]}`;

  return (
    <button
      type="button"
      className={mergeClasses(
        styles.root,
        props.size === 'critical' && styles.critical,
        state === 'pending' && styles.pending,
        state === 'failed' && styles.failed,
        flash,
      )}
      aria-label={`${accessibleName}, ${description}`}
      aria-pressed={lit}
      aria-busy={state === 'pending'}
      disabled={disabled}
      onClick={onPress}
    >
      <span>{label}</span>
      {props.legend ? (
        <span
          className={mergeClasses(
            styles.legend,
            lit && (armed ? styles.legendArmed : styles.legendActive),
          )}
          aria-hidden="true"
        >
          {props.legend}
        </span>
      ) : null}
      <span className={barClass} data-testid="annunciator-bar" aria-hidden="true" />
    </button>
  );
}
