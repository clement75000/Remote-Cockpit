import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { STALE_AFTER_MS } from '@remote-cockpit/domain';
import { aviationVars } from '@remote-cockpit/ui';
import { useSystems } from '../../features/flight-deck';
import { activeWaypoint, useFlightPlan, useFlightPlanProgress } from '../../features/navigation';
import { useAircraftState } from '../../shared/api/use-telemetry-queries';
import { useNow } from '../../shared/hooks/use-now';
import {
  flightIndicators,
  slotWidth,
  systemIndicators,
  waypointIndicator,
  type BarIndicator,
  type IndicatorSeverity,
} from './instrument-bar-model';

const useStyles = makeStyles({
  root: {
    gridArea: 'bar',
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalL,
    minHeight: '28px',
    minWidth: 0,
    margin: 0,
    paddingInline: `max(${tokens.spacingHorizontalM}, env(safe-area-inset-left))`,
    paddingBottom: 'env(safe-area-inset-bottom)',
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    overflowX: 'auto',
    scrollbarWidth: 'none',
  },
  item: { display: 'inline-flex', alignItems: 'baseline', gap: tokens.spacingHorizontalXS },
  label: { color: tokens.colorNeutralForeground3, fontWeight: tokens.fontWeightSemibold },
  value: {
    display: 'inline-block',
    textAlign: 'end',
    fontWeight: tokens.fontWeightBold,
    color: tokens.colorNeutralForeground1,
  },
  separator: {
    alignSelf: 'stretch',
    marginBlock: tokens.spacingVerticalXS,
    borderLeft: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
  },
  spacer: { flexGrow: 1 },
  normal: { color: aviationVars.avNormal },
  caution: { color: aviationVars.avCaution },
  warning: { color: aviationVars.avWarning },
  neutral: {},
  stale: { color: aviationVars.avCaution, fontWeight: tokens.fontWeightBold },
});

function Indicator({ indicator }: { readonly indicator: BarIndicator }) {
  const styles = useStyles();
  const { label, accessibleLabel, value, severity } = indicator;
  const tone: IndicatorSeverity = value === null ? 'caution' : severity;
  return (
    <span className={styles.item} title={accessibleLabel}>
      <span className={styles.label}>{label}</span>
      <span
        className={mergeClasses(styles.value, styles[tone])}
        style={{ minWidth: `${slotWidth(indicator)}ch` }}
      >
        {value ?? <span aria-label="no data">---</span>}
      </span>
    </span>
  );
}

/**
 * Permanent thin bar at the bottom of every page: flight readouts on the left, configuration and
 * alerts on the right. Missing or stale data shows amber dashes, never an old value.
 */
export function InstrumentBar() {
  const styles = useStyles();
  const stateQuery = useAircraftState();
  const systemsQuery = useSystems();
  const state = stateQuery.data ?? null;
  const systems = systemsQuery.data ?? null;
  const plan = useFlightPlan().data ?? null;
  const progress = useFlightPlanProgress();
  const now = useNow(1_000);
  // Client receive times: the server's sampledAt is on the sim PC's clock, which may differ.
  const stateStale = state !== null && now - stateQuery.dataUpdatedAt > STALE_AFTER_MS;
  const systemsStale = systems !== null && now - systemsQuery.dataUpdatedAt > STALE_AFTER_MS;
  const live = stateStale ? null : state;
  const flight = flightIndicators(live);
  const config = systemIndicators(systemsStale ? null : systems, live?.position.onGround ?? null);
  return (
    <footer className={styles.root} aria-label="Critical indicators">
      {flight.map((i) => (
        <Indicator key={i.id} indicator={i} />
      ))}
      <span className={styles.separator} aria-hidden="true" />
      <Indicator indicator={waypointIndicator(activeWaypoint(plan, progress))} />
      <span className={styles.separator} aria-hidden="true" />
      {config.map((i) => (
        <Indicator key={i.id} indicator={i} />
      ))}
      <span className={styles.spacer} />
      {stateStale || systemsStale ? <span className={styles.stale}>⚠ STALE</span> : null}
    </footer>
  );
}
