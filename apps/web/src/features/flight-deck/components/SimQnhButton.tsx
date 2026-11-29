import { makeStyles, tokens } from '@fluentui/react-components';
import type { BaroUnit, Hectopascals } from '@remote-cockpit/domain';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { formatBaro, simQnhSetting } from '../models/efis';

const useStyles = makeStyles({
  /** Legend over value, compact enough for the space left of the − key. */
  key: {
    justifySelf: 'end',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '2px',
    maxWidth: '100%',
    minWidth: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    paddingLeft: tokens.spacingHorizontalS,
    paddingRight: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    cursor: 'pointer',
    touchAction: 'manipulation',
    ':disabled': { cursor: 'not-allowed', color: tokens.colorNeutralForegroundDisabled },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  legend: {
    fontSize: tokens.fontSizeBase100,
    fontWeight: tokens.fontWeightSemibold,
    whiteSpace: 'nowrap',
  },
  value: { fontSize: tokens.fontSizeBase300, fontWeight: tokens.fontWeightBold },
});

export interface SimQnhButtonProps {
  /** "Captain" or "First officer", for the spoken name. */
  readonly owner: string;
  /** The simulator's sea-level pressure (hPa); `null` while unknown. */
  readonly simQnh: number | null;
  /** The unit the baro window shows: the key shows the value the same way. */
  readonly unit: BaroUnit;
  /** On STD there is no QNH to set. */
  readonly disabled: boolean;
  readonly onSet: (pressure: Hectopascals) => void;
}

/**
 * SIM QNH: the simulator's current sea-level pressure, set in the baro window with one tap, as the
 * simulator's "set altimeter" key (B) does.
 */
export function SimQnhButton({ owner, simQnh, unit, disabled, onSet }: SimQnhButtonProps) {
  const styles = useStyles();
  const setting = simQnhSetting(simQnh, unit);
  const shown = setting === null ? '----' : formatBaro(setting, unit);
  return (
    <button
      type="button"
      className={styles.key}
      disabled={disabled || setting === null}
      aria-label={
        setting === null
          ? `${owner} QNH from the simulator: unavailable`
          : `${owner} QNH: set the simulator value ${shown} ${unit}`
      }
      onClick={() => {
        if (setting !== null) onSet(setting);
      }}
    >
      <span className={styles.legend}>SIM QNH</span>
      <span className={styles.value}>{shown}</span>
    </button>
  );
}
