import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '../theme/themes';

export type StatusTone = 'normal' | 'caution' | 'warning' | 'neutral';

export interface StatusLightProps {
  readonly tone: StatusTone;
  /** Always shown next to the light: colour is never the only signal. */
  readonly label: string;
  /** Styles the label text, e.g. to hide it visually on a phone (it stays spoken). */
  readonly labelClassName?: string;
}

const TONE_COLOR: Readonly<Record<StatusTone, string>> = {
  normal: aviationVars.avNormal,
  caution: aviationVars.avCaution,
  warning: aviationVars.avWarning,
  neutral: aviationVars.avNeutral,
};

const useStyles = makeStyles({
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
  },
  dot: { width: '10px', height: '10px', borderRadius: tokens.borderRadiusCircular },
});

export function StatusLight({ tone, label, labelClassName }: StatusLightProps) {
  const styles = useStyles();
  return (
    <span className={styles.root} role="status" data-tone={tone}>
      <span
        className={styles.dot}
        style={{ backgroundColor: TONE_COLOR[tone] }}
        aria-hidden="true"
      />
      {labelClassName === undefined ? label : <span className={labelClassName}>{label}</span>}
    </span>
  );
}
