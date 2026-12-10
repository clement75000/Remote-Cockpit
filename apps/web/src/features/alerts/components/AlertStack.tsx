import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useLocation } from 'react-router';
import { useNow } from '../../../shared/hooks/use-now';
import { recentAlerts, shownAlerts, type AlertEntry } from '../models/alert-log';
import { quietHere } from '../models/alert-placement';
import { useAlertStore } from '../state/alert-store';
import { AlertRow } from './AlertRow';
import { IconHeading } from '../../../shared/components/IconHeading';

/** Phone portrait: the toasts span the width. */
const PHONE = '@media (max-width: 599px)';
/** Below the status strip and the page-key row. */
const TOASTS_TOP_PX = 136;

const useStyles = makeStyles({
  root: { display: 'contents' },
  // Live alerts sit top right, just below the page keys (strip + page-key row, 136 px), at every
  // size: the bottom of a page is where its main keys are (CHECK, the Home shortcuts, the map
  // controls in the thumb zone), and a toast there covered them. The top right holds readouts at
  // most, never a key a pilot is about to press.
  toasts: {
    position: 'fixed',
    zIndex: 10,
    right: `max(${tokens.spacingHorizontalL}, env(safe-area-inset-right))`,
    top: `calc(${String(TOASTS_TOP_PX)}px + env(safe-area-inset-top))`,
    width: 'min(380px, calc(100vw - 32px))',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    pointerEvents: 'none',
    [PHONE]: {
      right: `max(${tokens.spacingHorizontalS}, env(safe-area-inset-right))`,
      width: `calc(100vw - 2 * ${tokens.spacingHorizontalS})`,
    },
  },
  // The full list drops from the strip counter, top right, below the strip.
  panel: {
    position: 'fixed',
    zIndex: 11,
    top: 'calc(64px + env(safe-area-inset-top))',
    right: `max(${tokens.spacingHorizontalL}, env(safe-area-inset-right))`,
    width: 'min(480px, calc(100vw - 32px))',
  },
  live: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  item: {
    pointerEvents: 'auto',
    boxShadow: tokens.shadow8,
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

/**
 * Pages of cockpit panels filled edge to edge with controls (OVHD, ACFT, FCU, EFIS, RADIO): a toast in the corner
 * would sit on a key or a lever. Only warnings pop up there; cautions and advisories wait in the
 * strip counter.
 */
const PANEL_PAGE_PREFIXES: readonly string[] = [
  '/overhead/',
  '/aircraft/',
  '/flight/fcu',
  '/flight/efis',
  '/flight/radio',
];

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
            compact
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
 * Global alert overlay (docs/architecture/17 §10.4), in one fixed place on every page — top
 * right, below the page keys, compact, so it never covers a key: active conditions and recent
 * events (an event fades after `EVENT_SHOWN_MS`), most severe first (on top), at most three. Warnings use an assertive live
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
  const onPanels = PANEL_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const shown = shownAlerts(entries, now)
    .filter((alert) => !(onMap && alert.source === 'taxi'))
    .filter((alert) => alert.severity === 'warning' || !quietHere(alert, pathname, onPanels))
    .slice(0, MAX_SHOWN);
  const close = () => {
    setListOpen(false);
  };

  return (
    <div className={styles.root}>
      <div className={styles.toasts}>
        <LiveAlerts role="alert" alerts={shown.filter((alert) => alert.severity === 'warning')} />
        <LiveAlerts role="status" alerts={shown.filter((alert) => alert.severity !== 'warning')} />
      </div>
      {listOpen ? (
        <section
          className={mergeClasses(styles.panel, styles.list)}
          aria-labelledby="alert-list-title"
        >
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
