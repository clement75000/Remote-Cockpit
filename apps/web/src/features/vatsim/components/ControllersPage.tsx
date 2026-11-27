import { Body1, Button, Caption1, Spinner } from '@fluentui/react-components';
import { useState } from 'react';
import { CommandStatus } from '../../flight-deck';
import { useCom1Tuning } from '../hooks/use-com1-tuning';
import { useFlightAirports, useOwnPosition } from '../hooks/use-flight-airports';
import { useNetworkStations } from '../../../shared/api/use-network-queries';
import { formatDistanceNm } from '../models/network-view';
import { AirportStationsCard } from './AirportStationsCard';
import { NetworkStatusNotice } from './NetworkStatusNotice';
import { useOnlineStyles } from './online-styles';
import { StationRow } from './StationRow';
import { Card } from '../../../shared/components/Card';

/** Other staffed airports shown around the aircraft. */
const NEARBY_RADIUS_NM = 150;
const NEARBY_COUNT = 6;
const ENROUTE_COUNT = 8;

/** Online › ATC (FR-NET-02/03): the flight's airports, staffed airports nearby, en-route sectors. */
export function ControllersPage() {
  const styles = useOnlineStyles();
  const position = useOwnPosition();
  const flight = useFlightAirports();
  const stations = useNetworkStations(position);
  const tuning = useCom1Tuning();
  const [allEnroute, setAllEnroute] = useState(false);

  if (stations.isPending) return <Spinner label="Loading online ATC…" />;
  const data = stations.data;
  const roles = new Map(flight.map((airport) => [airport.icao, airport.roles]));
  const ours = flight.map(
    (airport) =>
      data?.airports.find((a) => a.icao === airport.icao) ?? {
        icao: airport.icao,
        name: null,
        position: null,
        distanceNm: null,
        controllers: [],
        atis: [],
      },
  );
  const nearby = (data?.airports ?? [])
    .filter((a) => !roles.has(a.icao) && a.controllers.length > 0)
    .filter((a) => position === null || (a.distanceNm !== null && a.distanceNm <= NEARBY_RADIUS_NM))
    .slice(0, position === null ? 0 : NEARBY_COUNT);
  const enroute = (data?.enroute ?? []).slice(0, allEnroute ? undefined : ENROUTE_COUNT);

  return (
    <div className={styles.page}>
      <NetworkStatusNotice />
      {stations.isError ? <Body1>{stations.error.message}</Body1> : null}
      <CommandStatus lifecycle={tuning.lifecycle} control="COM1 standby" />
      {ours.length > 0 ? (
        <section className={styles.grid} aria-label="Your airports">
          {ours.map((airport) => (
            <AirportStationsCard
              key={airport.icao}
              airport={airport}
              roles={roles.get(airport.icao) ?? []}
              com1={tuning.com1}
              onTune={tuning.onTune}
            />
          ))}
        </section>
      ) : (
        <Caption1 className={styles.muted}>
          Load a flight plan, or enter your VATSIM CID on the PILOT page, to see your airports
          first.
        </Caption1>
      )}
      <h2 className={styles.sectionTitle}>Nearby</h2>
      {nearby.length > 0 ? (
        <section className={styles.grid} aria-label="Staffed airports nearby">
          {nearby.map((airport) => (
            <AirportStationsCard
              key={airport.icao}
              airport={airport}
              com1={tuning.com1}
              onTune={tuning.onTune}
            />
          ))}
        </section>
      ) : (
        <Caption1 className={styles.muted}>
          {position
            ? `No staffed airport within ${String(NEARBY_RADIUS_NM)} NM.`
            : 'Position unknown.'}
        </Caption1>
      )}
      <Card
        id="enroute-title"
        label="En-route control"
        icon="atc"
        title="En route"
        titleStyle="sentence"
      >
        {enroute.length > 0 ? (
          <ul className={styles.list}>
            {enroute.map((station) => (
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
          <Body1 className={styles.muted}>No en-route controller online.</Body1>
        )}
        {(data?.enroute.length ?? 0) > ENROUTE_COUNT ? (
          <Button
            appearance="subtle"
            onClick={() => {
              setAllEnroute((all) => !all);
            }}
          >
            {allEnroute ? 'Show fewer' : `Show all ${String(data?.enroute.length ?? 0)}`}
          </Button>
        ) : null}
      </Card>
    </div>
  );
}
