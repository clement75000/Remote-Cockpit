import { Body1, Spinner, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useBriefings } from '../hooks/use-briefings';
import { BriefingCard } from './BriefingCard';
import { useEfbStyles } from './efb-styles';

const useStyles = makeStyles({
  /** The page's own width decides the layout (container query), not the screen's. */
  // No bottom padding: the advisory line already ends the page.
  frame: { containerType: 'inline-size', paddingBottom: 0 },
  /** Departure beside arrival from a tablet's width, each card the same height. */
  pair: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'minmax(0, 1fr)',
    '@container (min-width: 660px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
  },
  note: { margin: 0, color: tokens.colorNeutralForeground3 },
});

/** Ops › BRIEF: departure and arrival briefings generated from the OFP and the weather. */
export function BriefingPage() {
  const styles = useStyles();
  const efb = useEfbStyles();
  const { briefings, loading } = useBriefings();
  if (loading) return <Spinner label="Loading the flight plan" />;
  const runwayWind = briefings
    ? briefings.departure.runwayWind !== null || briefings.arrival.runwayWind !== null
    : false;
  return (
    <section className={mergeClasses(efb.root, styles.frame)} aria-label="Briefings">
      {briefings ? (
        <>
          <div className={styles.pair}>
            <BriefingCard briefing={briefings.departure} />
            <BriefingCard briefing={briefings.arrival} />
          </div>
          <Body1 as="p" className={styles.note}>
            Advisory, for simulation only. Brief from the charts and the aircraft.
            {runwayWind ? ' Runway wind uses the runway number as its heading: approximate.' : ''}
          </Body1>
        </>
      ) : (
        <Body1>No flight plan. Import your SimBrief OFP in Flight › F-PLN to get briefings.</Body1>
      )}
    </section>
  );
}
