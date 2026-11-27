import { Body1, Caption1, makeStyles, tokens } from '@fluentui/react-components';
import { ValueReadout } from '@remote-cockpit/ui';
import { useAircraftStatus } from '../hooks/use-aircraft-status';
import { Card } from '../../../shared/components/Card';

const useStyles = makeStyles({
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
    <Card
      id="aircraft-status-title"
      icon="aircraftState"
      title="Aircraft status"
      titleStyle="sentence"
      actions={status.regime ? <span className={styles.regime}>{status.regime}</span> : undefined}
    >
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
