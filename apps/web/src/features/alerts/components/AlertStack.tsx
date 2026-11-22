import { Button, makeStyles, tokens } from '@fluentui/react-components';
import { useLocation } from 'react-router';
import { useNow } from '../../../shared/hooks/use-now';
import { recentAlerts, shownAlerts, type AlertEntry } from '../models/alert-log';
import { useAlertStore } from '../state/alert-store';
import { AlertRow } from './AlertRow';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  root: {
    position: 'fixed',
    zIndex: 10,
    // Below the strip and the page-key row: alerts never cover navigation (strip 56 + keys 56 +
    // gaps).
    top: 'calc(136px + env(safe-area-inset-top))',
    left: '50%',
    transform: 'translateX(-50%)',
    width: 'min(560px, calc(100vw - 32px))',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    pointerEvents: 'none',
  },
  live: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  item: {
    pointerEvents: 'auto',
    boxShadow: tokens.shadow16,
    borderRadius: tokens.borderRadiusMedium,
  },
  list: {
    pointerEvents: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    maxHeight: '60dvh',
    overflowY: 'auto',
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusLarge,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow28,
  },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  heading: {
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    letterSpacing: '0.08em',
  },
  empty: { margin: 0, color: tokens.colorNeutralForeground3 },
});

const MAX_SHOWN = 3;
const MAP_PAGES: ReadonlySet<string> = new Set(['/airport/taxi', '/flight/map']);

function LiveAlerts({
  alerts,
  role,
}: {
  readonly alerts: readonly AlertEntry[];
  readonly role: 'alert' | 'status';
}) {
  const styles = useStyles();
  const dismiss = useAlertStore((state) => state.dismiss);
  return (
    <div role={role} className={styles.live}>
      {alerts.map((alert) => (
        <div key={alert.id} className={styles.item}>
          <AlertRow
            alert={alert}
            onDismiss={() => {
              dismiss(alert.id);
            }}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * Global alert overlay (docs/architecture/17 §10.4), in one fixed place on every page: active
 * conditions and recent events, most severe first, at most three. Warnings use an assertive live
 * region, cautions and advisories a polite one. The strip counter opens the full list.
 */
export function AlertStack() {
  const styles = useStyles();
  const entries = useAlertStore((state) => state.entries);
  const listOpen = useAlertStore((state) => state.listOpen);
  const setListOpen = useAlertStore((state) => state.setListOpen);
  const now = useNow(1_000);
  const { pathname } = useLocation();
  // The map pages show the taxi alerts over the map, with their distances: not twice.
  const onMap = MAP_PAGES.has(pathname);
  const shown = shownAlerts(entries, now)
    .filter((alert) => !(onMap && alert.source === 'taxi'))
    .slice(0, MAX_SHOWN);
  const close = () => {
    setListOpen(false);
  };

  return (
    <div className={styles.root}>
      <LiveAlerts role="alert" alerts={shown.filter((alert) => alert.severity === 'warning')} />
      <LiveAlerts role="status" alerts={shown.filter((alert) => alert.severity !== 'warning')} />
      {listOpen ? (
        <section className={styles.list} aria-labelledby="alert-list-title">
          <div className={styles.header}>
            <IconHeading icon="alerts" id="alert-list-title" className={styles.heading}>
              ALL ALERTS
            </IconHeading>
            <Button appearance="subtle" size="large" onClick={close}>
              Close
            </Button>
          </div>
          {entries.length === 0 ? <p className={styles.empty}>No alerts this session.</p> : null}
          {recentAlerts(entries, 50).map((alert) => (
            <AlertRow key={alert.id} alert={alert} onOpen={close} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
