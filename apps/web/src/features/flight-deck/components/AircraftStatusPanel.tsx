import { Body1, Caption1, Card, Subtitle2, makeStyles, tokens } from '@fluentui/react-components';
import { ValueReadout } from '@remote-cockpit/ui';
import { useAircraftStatus } from '../hooks/use-aircraft-status';

const useStyles = makeStyles({
  card: { padding: tokens.spacingHorizontalL },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
  },
  regime: { fontWeight: tokens.fontWeightBold, letterSpacing: '0.06em' },
  grid: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
    marginTop: tokens.spacingVerticalM,
  },
  position: { fontFamily: tokens.fontFamilyMonospace, color: tokens.colorNeutralForeground2 },
});

/** Live aircraft flight data, the Phase 1 situational-awareness baseline. */
export function AircraftStatusPanel() {
  const styles = useStyles();
  const status = useAircraftStatus();
  return (
    <Card className={styles.card} aria-labelledby="aircraft-status-title">
      <div className={styles.header}>
        <Subtitle2 as="h2" id="aircraft-status-title">
          Aircraft status
        </Subtitle2>
        {status.regime ? <span className={styles.regime}>{status.regime}</span> : null}
      </div>
      {status.title ? <Caption1>{status.title}</Caption1> : null}
      {status.notice ? <Body1 as="p">{status.notice}</Body1> : null}
      <div className={styles.grid}>
        {status.readouts.map((readout) => (
          <ValueReadout
            key={readout.id}
            label={readout.label}
            value={readout.value}
            unit={readout.unit}
            accessibleLabel={readout.accessibleLabel}
            accessibleUnit={readout.accessibleUnit}
            stale={status.stale}
          />
        ))}
      </div>
      <Caption1 className={styles.position} aria-label="Aircraft position">
        {status.position ?? "--°--.--' ---°--.--'"}
      </Caption1>
    </Card>
  );
}
