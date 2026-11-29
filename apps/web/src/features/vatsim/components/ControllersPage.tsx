import { Body1, Button, Caption1, Spinner } from '@fluentui/react-components';
import { useState } from 'react';
import { CommandStatus } from '../../flight-deck';
import { useCom1Tuning } from '../hooks/use-com1-tuning';
import { useFlightAirports, useOwnPosition } from '../hooks/use-flight-airports';
import { useNetworkStations } from '../../../shared/api/use-network-queries';
import { formatDistanceNm } from '../models/network-view';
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
import { StationRow } from './StationRow';
import { Card } from '../../../shared/components/Card';

/** Online › ATC (FR-NET-02/03): the flight's airports, staffed airports nearby, en-route sectors. */
export function ControllersPage() {
  const styles = useOnlineStyles();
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
    <div className={styles.page}>
      <NetworkStatusNotice />
      {stations.isError ? <Body1>{stations.error.message}</Body1> : null}
      <StationFilterBar filter={filter} onChange={setFilter} />
      <CommandStatus lifecycle={tuning.lifecycle} control="COM1 standby" />
      {view.ours.length > 0 ? (
        <section className={styles.grid} aria-label="Your airports">
          {view.ours.map(card)}
        </section>
      ) : filtering ? null : (
        <Caption1 className={styles.muted}>
          Load a flight plan, or enter your VATSIM CID on the PILOT page, to see your airports
          first.
        </Caption1>
      )}
      <h2 className={styles.sectionTitle}>{searching ? 'Found' : 'Nearby'}</h2>
      {view.nearby.length > 0 ? (
        <section
          className={styles.grid}
          aria-label={searching ? 'Staffed airports found' : 'Staffed airports nearby'}
        >
          {view.nearby.map(card)}
        </section>
      ) : (
        <Caption1 className={styles.muted}>
          {filtering
            ? 'No station matches.'
            : position
              ? `No staffed airport within ${String(NEARBY_RADIUS_NM)} NM.`
              : 'Position unknown.'}
        </Caption1>
      )}
      {showsEnroute(filter.type) ? (
        <Card
          id="enroute-title"
          label="En-route control"
          icon="atc"
          title="En route"
          titleStyle="sentence"
        >
          {view.enroute.length > 0 ? (
            <ul className={styles.list}>
              {view.enroute.map((station) => (
                <li key={station.controller.callsign}>
                  <Caption1 className={styles.muted}>
                    {station.overhead ? 'OVERHEAD · ' : ''}
                    {station.sectorName ?? 'Sector unknown'}
                    {station.distanceNm !== null && !station.overhead
                      ? ` · ${formatDistanceNm(station.distanceNm) ?? ''}`
                      : ''}
                  </Caption1>
                  <ul className={styles.list}>
                    <StationRow
                      controller={station.controller}
                      com1={tuning.com1}
                      onTune={tuning.onTune}
                    />
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <Body1 className={styles.muted}>
              {filtering ? 'No sector matches.' : 'No en-route controller online.'}
            </Body1>
          )}
          {view.enrouteTotal > view.enrouteLimit ? (
            <Button
              appearance="subtle"
              onClick={() => {
                setAllEnroute((all) => !all);
              }}
            >
              {allEnroute ? 'Show fewer' : `Show all ${String(view.enrouteTotal)}`}
            </Button>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
