import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useLayoutStore } from '../../../shared/state/layout-store';
import { DueChecklistCard } from '../../checklist';
import { useAutoflight, useSystems } from '../../flight-deck';
import { useFlightPlan } from '../../navigation';
import { pendingSuggestions, usePhaseContext } from '../../phase';
import { shortcutKeys } from '../models/dashboard-view';
import { AircraftStateCard } from './AircraftStateCard';
import { FlightProgressCard } from './FlightProgressCard';
import { NextActionsCard } from './NextActionsCard';
import { RecentAlertsCard } from './RecentAlertsCard';
import { ShortcutRow } from './ShortcutRow';
import { useCardStyles } from './dashboard-styles';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  // Phone: one column, the shortcut keys at the bottom (thumb zone). Tablet landscape: 12
  // columns, state and progress on 8, the checklist on 4 over two rows (docs/architecture/17 §8.1).
  root: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    height: '100%',
    minHeight: 0,
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridTemplateRows: 'minmax(0, 1fr) auto',
    gridTemplateAreas: '"cards" "keys"',
  },
  cards: {
    gridArea: 'cards',
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    alignContent: 'start',
    minHeight: 0,
    overflowY: 'auto',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridTemplateAreas: '"state" "checklist" "progress" "next" "alerts"',
    '@media (min-width: 768px)': {
      gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)',
      gridTemplateAreas: '"state checklist" "progress checklist" "next alerts"',
    },
    '@media (min-width: 1280px)': {
      gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr)',
      gridTemplateAreas:
        '"state state checklist" "progress progress checklist" "next alerts checklist"',
    },
  },
  state: { gridArea: 'state' },
  checklist: { gridArea: 'checklist' },
  progress: { gridArea: 'progress' },
  next: { gridArea: 'next', '@media (max-width: 599px)': { display: 'none' } },
  alerts: { gridArea: 'alerts' },
  keys: { gridArea: 'keys' },
  srOnly: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
});

/**
 * Home (docs/architecture/17-pilot-ux-redesign.md §8.1): the situation in two seconds and the
 * next step one touch away. In the sterile phases (takeoff, landing) NEXT and ALERTS give way, so
 * fewer things are on screen in the busiest seconds.
 */
export function DashboardPage() {
  const styles = useStyles();
  const card = useCardStyles();
  const { phase, profile } = usePhaseContext();
  const systems = useSystems().data ?? null;
  const autoflight = useAutoflight().data ?? null;
  const hasFlightPlan = (useFlightPlan().data ?? null) !== null;
  const lastPage = useLayoutStore((state) => state.lastPage);
  const sterile = profile?.sterile ?? false;
  const suggestions = profile
    ? pendingSuggestions(profile, { systems, autoflight, hasFlightPlan })
    : [];

  return (
    <section className={styles.root} aria-labelledby="home-title">
      <h1 id="home-title" className={styles.srOnly}>
        Home
      </h1>
      <div className={styles.cards}>
        <div className={styles.state}>
          <AircraftStateCard />
        </div>
        <section
          className={mergeClasses(card.card, styles.checklist)}
          aria-labelledby="home-checklist-title"
        >
          <IconHeading icon="checklist" id="home-checklist-title" className={card.title}>
            CHECKLIST
          </IconHeading>
          <DueChecklistCard />
        </section>
        <div className={styles.progress}>
          <FlightProgressCard phase={phase} />
        </div>
        {sterile ? null : (
          <>
            <div className={styles.next}>
              <NextActionsCard suggestions={suggestions} />
            </div>
            <div className={styles.alerts}>
              <RecentAlertsCard />
            </div>
          </>
        )}
      </div>
      <div className={styles.keys}>
        <ShortcutRow keys={shortcutKeys(profile, lastPage)} />
      </div>
    </section>
  );
}
