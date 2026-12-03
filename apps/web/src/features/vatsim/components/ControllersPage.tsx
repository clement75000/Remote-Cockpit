import { Body1, Spinner, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useState } from 'react';
import { CommandStatus } from '../../flight-deck';
import { useCom1Tuning } from '../hooks/use-com1-tuning';
import { useFlightAirports, useOwnPosition } from '../hooks/use-flight-airports';
import { useNetworkStations } from '../../../shared/api/use-network-queries';
import {
  NEARBY_RADIUS_NM,
  NO_FILTER,
  atcView,
  isFiltering,
  showsEnroute,
  type StationFilter,
} from '../models/station-filter';
import { AirportStationsCard } from './AirportStationsCard';
import { NetworkStatusNotice } from './NetworkStatusNotice';
import { useOnlineStyles } from './online-styles';
import { StationFilterBar } from './StationFilterBar';
import { EnrouteCard } from './EnrouteCard';

const useStyles = makeStyles({
  /** The page's own width decides the layout (container query), not the screen's. */
  frame: { containerType: 'inline-size' },
  /**
   * Wide pages: the airports on the left, the en-route sectors beside them, kept in view while
   * the airports scroll (their tune keys close to their callsigns, not a screen's width away).
   */
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    '@container (min-width: 1000px)': {
      display: 'grid',
      // The sectors' column stays narrow enough to keep each frequency by its callsign.
      gridTemplateColumns: 'minmax(0, 1fr) clamp(340px, 30%, 30rem)',
      columnGap: tokens.spacingHorizontalM,
      alignItems: 'start',
    },
  },
  enroute: { '@container (min-width: 1000px)': { position: 'sticky', top: 0 } },
});

/** Online › ATC (FR-NET-02/03): the flight's airports, staffed airports nearby, en-route sectors. */
export function ControllersPage() {
  const online = useOnlineStyles();
  const styles = useStyles();
  const position = useOwnPosition();
  const flight = useFlightAirports();
  const stations = useNetworkStations(position);
  const tuning = useCom1Tuning();
  const [allEnroute, setAllEnroute] = useState(false);
  const [filter, setFilter] = useState<StationFilter>(NO_FILTER);

  if (stations.isPending) return <Spinner label="Loading online ATC…" />;
  const roles = new Map(flight.map((airport) => [airport.icao, airport.roles]));
  const filtering = isFiltering(filter);
  const searching = filter.query.trim() !== '';
  const view = atcView({
    airports: stations.data?.airports ?? [],
    enroute: stations.data?.enroute ?? [],
    flight: flight.map((airport) => airport.icao),
    hasPosition: position !== null,
    filter,
    allEnroute,
  });
  const card = (airport: (typeof view.ours)[number]) => (
    <AirportStationsCard
      key={airport.icao}
      airport={airport}
      roles={roles.get(airport.icao) ?? []}
      com1={tuning.com1}
      onTune={tuning.onTune}
    />
  );

  return (
    <div className={mergeClasses(online.page, styles.frame)}>
      <NetworkStatusNotice />
      {stations.isError ? <Body1>{stations.error.message}</Body1> : null}
      <StationFilterBar filter={filter} onChange={setFilter} />
      <CommandStatus lifecycle={tuning.lifecycle} control="COM1 standby" />
      <div className={styles.body}>
        <div className={online.page}>
          {view.ours.length > 0 ? (
            <section className={online.grid} aria-label="Your airports">
              {view.ours.map(card)}
            </section>
          ) : filtering ? null : (
            <Body1 className={online.muted}>
              Load a flight plan, or enter your VATSIM CID on the PILOT page, to see your airports
              first.
            </Body1>
          )}
          <h2 className={online.sectionTitle}>{searching ? 'Found' : 'Nearby'}</h2>
          {view.nearby.length > 0 ? (
            <section
              className={online.grid}
              aria-label={searching ? 'Staffed airports found' : 'Staffed airports nearby'}
            >
              {view.nearby.map(card)}
            </section>
          ) : (
            <Body1 className={online.muted}>
              {filtering
                ? 'No station matches.'
                : position
                  ? `No staffed airport within ${String(NEARBY_RADIUS_NM)} NM.`
                  : 'Position unknown.'}
            </Body1>
          )}
        </div>
        {showsEnroute(filter.type) ? (
          <EnrouteCard
            className={styles.enroute}
            view={view}
            filtering={filtering}
            allEnroute={allEnroute}
            onToggleAll={() => {
              setAllEnroute((all) => !all);
            }}
            com1={tuning.com1}
            onTune={tuning.onTune}
          />
        ) : null}
      </div>
    </div>
  );
}
