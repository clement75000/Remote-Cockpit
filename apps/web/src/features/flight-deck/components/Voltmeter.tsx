import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalXXS,
  },
  label: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
  window: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '2px',
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`,
    border: `${tokens.strokeWidthThicker} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    color: aviationVars.avDisplay,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
  },
  digits: { fontSize: tokens.fontSizeBase600, lineHeight: tokens.lineHeightBase600 },
  unit: { fontSize: tokens.fontSizeBase200 },
});

/** An ELEC-panel segment display, e.g. "BAT 1  28.0 V". `value` is in volts. */
export function Voltmeter({
  label,
  name,
  value,
}: {
  readonly label: string;
  readonly name: string;
  readonly value: number;
}) {
  const styles = useStyles();
  const text = value.toFixed(1);
  return (
    <div className={styles.root} role="group" aria-label={`${name} voltage, ${text} volts`}>
      <span className={styles.label} aria-hidden="true">
        {label}
      </span>
      <span className={styles.window} aria-hidden="true">
        <span className={styles.digits}>{text}</span>
        <span className={styles.unit}>V</span>
      </span>
    </div>
  );
}
