import { makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useNow } from '../../../shared/hooks/use-now';
import { activeWaypoint, useFlightPlan, useFlightPlanProgress } from '../../navigation';
import { PhaseTimeline, type OperationalPhase } from '../../phase';
import { progressView } from '../models/dashboard-view';
import { useCardStyles } from './dashboard-styles';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  route: {
    display: 'grid',
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightBold,
  },
  track: {
    position: 'relative',
    height: '6px',
    borderRadius: '3px',
    backgroundColor: tokens.colorNeutralBackground4,
  },
  flown: {
    position: 'absolute',
    insetBlock: 0,
    left: 0,
    borderRadius: '3px',
    backgroundColor: aviationVars.avManaged,
  },
  ownship: {
    position: 'absolute',
    top: '50%',
    width: '14px',
    height: '14px',
    marginLeft: '-7px',
    marginTop: '-7px',
    borderRadius: tokens.borderRadiusCircular,
    border: `2px solid ${tokens.colorNeutralBackground2}`,
    backgroundColor: tokens.colorNeutralForeground1,
  },
  facts: {
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalL,
    fontFamily: tokens.fontFamilyMonospace,
    color: tokens.colorNeutralForeground2,
  },
  waypoint: {
    display: 'flex',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalM,
    fontFamily: tokens.fontFamilyMonospace,
    fontVariantNumeric: 'tabular-nums',
  },
  waypointLabel: { color: tokens.colorNeutralForeground3, fontWeight: tokens.fontWeightSemibold },
  waypointIdent: {
    color: aviationVars.avManaged,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightBold,
  },
  load: {
    display: 'inline-grid',
    placeItems: 'center',
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avSelected}`,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    textDecorationLine: 'none',
    alignSelf: 'flex-start',
  },
});

/** Home › FLIGHT PROGRESS: origin → destination, distance flown, to go, ETA, and the phases. */
export function FlightProgressCard({ phase }: { readonly phase: OperationalPhase | null }) {
  const card = useCardStyles();
  const styles = useStyles();
  const plan = useFlightPlan().data ?? null;
  const progress = useFlightPlanProgress();
  const position = useAircraftState().data?.position ?? null;
  const now = useNow(10_000);
  const waypoint = activeWaypoint(plan, progress);
  const view = progressView(plan, progress, position, now);
  const percent = `${String(Math.round((view?.fraction ?? 0) * 100))}%`;
  return (
    <section className={card.card} aria-labelledby="home-progress-title">
      <IconHeading icon="progress" id="home-progress-title" className={card.title}>
        FLIGHT PROGRESS
      </IconHeading>
      {view ? (
        <>
          <div className={styles.route}>
            <span>{view.origin}</span>
            <div
              className={styles.track}
              role="img"
              aria-label={`${percent} of the route flown from ${view.origin} to ${view.destination}`}
            >
              <span className={styles.flown} style={{ width: percent }} />
              <span className={styles.ownship} style={{ left: percent }} />
            </div>
            <span>{view.destination}</span>
          </div>
          {waypoint ? (
            <div className={styles.waypoint} aria-label="Next waypoint">
              <span className={styles.waypointLabel}>TO</span>
              <span className={styles.waypointIdent}>{waypoint.ident}</span>
              <span>{waypoint.distanceNm.toFixed(1)} NM</span>
              {waypoint.ete ? <span>{waypoint.ete}</span> : null}
            </div>
          ) : null}
          <div className={styles.facts}>
            <span>{view.toGoNm === null ? '— NM to go' : `${String(view.toGoNm)} NM to go`}</span>
            <span>ETA {view.eta ?? '--:--Z'}</span>
          </div>
        </>
      ) : (
        <>
          <p className={card.muted}>No flight plan.</p>
          <Link className={styles.load} to="/flight/plan">
            LOAD FLIGHT PLAN ›
          </Link>
        </>
      )}
      <PhaseTimeline phase={phase} />
    </section>
  );
}
