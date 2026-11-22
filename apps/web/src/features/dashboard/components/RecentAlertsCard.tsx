import { Button, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { AlertRow, recentAlerts, useAlertStore } from '../../alerts';
import { useCardStyles } from './dashboard-styles';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  list: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  all: { minHeight: touchTarget.standard, alignSelf: 'flex-start' },
});

/** Home › ALERTS: the three latest alerts, newest first; "All alerts" opens the list. */
export function RecentAlertsCard() {
  const card = useCardStyles();
  const styles = useStyles();
  const entries = useAlertStore((state) => state.entries);
  const setListOpen = useAlertStore((state) => state.setListOpen);
  const latest = recentAlerts(entries, 3);
  return (
    <section className={card.card} aria-labelledby="home-alerts-title">
      <IconHeading icon="alerts" id="home-alerts-title" className={card.title}>
        ALERTS
      </IconHeading>
      {latest.length === 0 ? (
        <p className={card.muted}>No alerts this session.</p>
      ) : (
        <div className={styles.list}>
          {latest.map((alert) => (
            <AlertRow key={alert.id} alert={alert} />
          ))}
          <Button
            className={styles.all}
            appearance="subtle"
            onClick={() => {
              setListOpen(true);
            }}
          >
            All alerts
          </Button>
        </div>
      )}
    </section>
  );
}
