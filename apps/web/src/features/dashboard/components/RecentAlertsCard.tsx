import { Button, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { AlertRow, recentAlerts, useAlertStore } from '../../alerts';
import { Card, CardEmpty } from '../../../shared/components/Card';

const useStyles = makeStyles({
  list: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  all: { minHeight: touchTarget.standard, alignSelf: 'flex-start' },
});

/** Home › ALERTS: the three latest alerts, newest first; "All alerts" opens the list. */
export function RecentAlertsCard() {
  const styles = useStyles();
  const entries = useAlertStore((state) => state.entries);
  const setListOpen = useAlertStore((state) => state.setListOpen);
  const latest = recentAlerts(entries, 3);
  return (
    <Card id="home-alerts-title" icon="alerts" title="ALERTS">
      {latest.length === 0 ? (
        <CardEmpty>No alerts this session.</CardEmpty>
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
    </Card>
  );
}
