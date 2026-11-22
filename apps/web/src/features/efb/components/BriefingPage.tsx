import { Body1, Caption1, Spinner } from '@fluentui/react-components';
import { useBriefings } from '../hooks/use-briefings';
import { BriefingCard } from './BriefingCard';
import { useEfbStyles } from './efb-styles';

/** Ops › BRIEF: departure and arrival briefings generated from the OFP and the weather. */
export function BriefingPage() {
  const styles = useEfbStyles();
  const { briefings, loading } = useBriefings();
  if (loading) return <Spinner label="Loading the flight plan" />;
  return (
    <section className={styles.root} aria-label="Briefings">
      {briefings ? (
        <>
          <div className={styles.grid}>
            <BriefingCard briefing={briefings.departure} />
            <BriefingCard briefing={briefings.arrival} />
          </div>
          <Caption1>
            Advisory, for simulation only. Brief from the charts and the aircraft.
          </Caption1>
        </>
      ) : (
        <Body1>No flight plan. Import your SimBrief OFP in Flight › F-PLN to get briefings.</Body1>
      )}
    </section>
  );
}
