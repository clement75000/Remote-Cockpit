import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { SegmentDisplay } from './SegmentDisplay';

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
  /** The frame printed round the bezel on the panel: a light outline, panel paint inside it. */
  frame: {
    display: 'inline-flex',
    padding: tokens.spacingHorizontalS,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avPanelLegend}`,
    borderRadius: tokens.borderRadiusXLarge,
  },
  /** The raised bezel the display window is set in, as on the panel. */
  bezel: {
    display: 'inline-flex',
    padding: tokens.spacingHorizontalXXS,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground4,
    boxShadow: tokens.shadow2,
  },
  display: { fontSize: tokens.fontSizeHero700 },
});

/** An ELEC-panel voltmeter, e.g. "BAT 1  28.0 V": a segment display in its bezel. `value` is in volts. */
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
      <span className={styles.frame} aria-hidden="true">
        <span className={styles.bezel}>
          <SegmentDisplay className={styles.display} text={`${text} V`} />
        </span>
      </span>
    </div>
  );
}
