import {
  Body1,
  Button,
  Input,
  MessageBar,
  MessageBarBody,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import { touchTarget } from '@remote-cockpit/ui';
import { useNow } from '../../../shared/hooks/use-now';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useMetars } from '../hooks/use-metars';
import { normaliseStations } from '../models/metar-view';
import { MetarCard } from './MetarCard';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    height: '100%',
    minHeight: 0,
  },
  form: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', alignItems: 'center' },
  input: { width: '9em', minHeight: touchTarget.standard },
  button: { minHeight: touchTarget.standard },
  list: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
    alignContent: 'start',
    overflowY: 'auto',
    minHeight: 0,
    paddingBottom: tokens.spacingVerticalM,
  },
});

const MAX_EXTRA_STATIONS = 8;

export interface FlightAirport {
  readonly icao: string;
  /** `DEP`, `ARR`, `ALTN`. */
  readonly roles: readonly string[];
}

/** Operations › Weather: live METARs of the flight's airports and of stations the pilot adds. */
export function WeatherPage({ flight }: { readonly flight: readonly FlightAirport[] }) {
  const styles = useStyles();
  const now = useNow(30_000);
  const extra = usePreferencesStore((state) => state.weatherStations);
  const setExtra = usePreferencesStore((state) => state.setWeatherStations);
  const [entry, setEntry] = useState('');
  const stations = normaliseStations([...flight.map((a) => a.icao), ...extra]);
  const metars = useMetars(stations);
  const roles = new Map(flight.map((airport) => [airport.icao, airport.roles]));

  const add = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const [code] = normaliseStations([entry]);
    if (!code) return;
    setExtra(normaliseStations([...extra, code]).slice(0, MAX_EXTRA_STATIONS));
    setEntry('');
  };

  return (
    <section className={styles.root} aria-label="Weather">
      <form className={styles.form} onSubmit={add}>
        <Input
          className={styles.input}
          value={entry}
          onChange={(_, data) => {
            setEntry(data.value.toUpperCase().slice(0, 4));
          }}
          placeholder="ICAO"
          aria-label="Add a METAR station (ICAO code)"
        />
        <Button
          className={styles.button}
          type="submit"
          disabled={normaliseStations([entry]).length === 0}
        >
          Add station
        </Button>
        {metars.isFetching ? <Spinner size="tiny" label="Updating" /> : null}
      </form>
      {stations.length === 0 ? (
        <Body1>
          Load a flight plan, or add a station, to see its live METAR. Reports refresh every 5
          minutes.
        </Body1>
      ) : null}
      {metars.isError ? (
        <MessageBar intent="warning">
          <MessageBarBody>{metars.error.message}</MessageBarBody>
        </MessageBar>
      ) : null}
      <div className={styles.list}>
        {(metars.data?.reports ?? []).map((report) => (
          <MetarCard
            key={report.station}
            report={report}
            now={now}
            roles={roles.get(report.station) ?? []}
            actions={
              extra.includes(report.station) ? (
                <Button
                  size="small"
                  appearance="subtle"
                  aria-label={`Remove ${report.station}`}
                  onClick={() => {
                    setExtra(extra.filter((station) => station !== report.station));
                  }}
                >
                  Remove
                </Button>
              ) : null
            }
          />
        ))}
      </div>
    </section>
  );
}
