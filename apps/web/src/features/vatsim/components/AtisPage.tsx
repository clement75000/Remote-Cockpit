import { Badge, Body1, Caption1, Spinner, mergeClasses } from '@fluentui/react-components';
import type { AirportStationsDto } from '@remote-cockpit/shared';
import { useNow } from '../../../shared/hooks/use-now';
import { MetarCard, useMetars } from '../../weather';
import { useFlightAirports, useOwnPosition } from '../hooks/use-flight-airports';
import { useNetworkStations } from '../../../shared/api/use-network-queries';
import { connectedFor } from '../models/network-view';
import { NetworkStatusNotice } from './NetworkStatusNotice';
import { useOnlineStyles } from './online-styles';

/** Nearest airports with an ATIS shown after the flight's own. */
const NEARBY_ATIS = 3;

/** Online › ATIS (FR-NET-03): ATIS letter and text beside the live METAR, per airport. */
export function AtisPage() {
  const styles = useOnlineStyles();
  const now = useNow(30_000);
  const flight = useFlightAirports();
  const stations = useNetworkStations(useOwnPosition());
  const airports = stations.data?.airports ?? [];
  const roles = new Map(flight.map((a) => [a.icao, a.roles]));
  const nearby = airports
    .filter((a) => !roles.has(a.icao) && a.atis.length > 0)
    .slice(0, NEARBY_ATIS);
  const shown = [...flight.map((a) => a.icao), ...nearby.map((a) => a.icao)];
  const metars = useMetars(shown);
  const byIcao = new Map<string, AirportStationsDto>(airports.map((a) => [a.icao, a]));

  return (
    <div className={styles.page}>
      <NetworkStatusNotice />
      {stations.isPending ? <Spinner label="Loading ATIS…" /> : null}
      {shown.length === 0 && !stations.isPending ? (
        <Body1>
          No ATIS online near you. Load a flight plan, or enter your CID, to follow your airports.
        </Body1>
      ) : null}
      <div className={styles.grid}>
        {shown.map((icao) => {
          const atis = byIcao.get(icao)?.atis ?? [];
          const report = metars.data?.reports.find((r) => r.station === icao);
          return (
            <section key={icao} className={styles.card} aria-label={`ATIS and METAR ${icao}`}>
              <div className={styles.cardHeader}>
                <span className={styles.code}>{icao}</span>
                {(roles.get(icao) ?? []).map((role) => (
                  <Badge key={role} appearance="outline" size="small">
                    {role}
                  </Badge>
                ))}
              </div>
              {atis.length === 0 ? (
                <Caption1 className={styles.muted}>No ATIS online.</Caption1>
              ) : null}
              {atis.map((station) => (
                <div key={station.callsign}>
                  <div className={styles.cardHeader}>
                    <Badge
                      appearance="filled"
                      size="extra-large"
                      aria-label={`Information ${station.code ?? 'unknown'}`}
                    >
                      {station.code ?? '?'}
                    </Badge>
                    <Caption1>
                      {station.kind === 'departure'
                        ? 'Departure ATIS'
                        : station.kind === 'arrival'
                          ? 'Arrival ATIS'
                          : 'ATIS'}{' '}
                      <span className={styles.mono}>{station.frequency}</span>
                    </Caption1>
                    <Caption1 className={mergeClasses(styles.muted, styles.push)}>
                      online {connectedFor(station.logonAt, now)}
                    </Caption1>
                  </div>
                  <p className={styles.text}>{station.lines.join(' ') || 'No ATIS text.'}</p>
                </div>
              ))}
              {report ? <MetarCard report={report} now={now} /> : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
