import {
  Body1,
  Button,
  Caption1,
  Card,
  Field,
  Input,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useMemo, useState, type SyntheticEvent } from 'react';
import { parseIcao } from '@remote-cockpit/maps';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useAirportMap } from '../hooks/use-airport-map';
import { useAirportSelectionStore } from '../state/airport-selection-store';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  form: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: tokens.spacingHorizontalS,
  },
  input: { width: '8em' },
  button: { minHeight: touchTarget.standard },
  heading: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: tokens.spacingHorizontalS,
  },
  muted: { color: tokens.colorNeutralForeground3 },
  caution: { color: aviationVars.avCaution },
  runways: { margin: 0, paddingInlineStart: tokens.spacingHorizontalL },
  mono: { fontFamily: tokens.fontFamilyMonospace },
});

const formatLength = (metres: number): string => Math.round(metres).toLocaleString('en-US');

/** Airport selection and facts (FR-NAV-03). The diagram itself is drawn on the moving map. */
export function AirportPanel() {
  const styles = useStyles();
  const state = useAircraftState();
  const p = state.data?.position;
  const fix = useMemo(() => (p ? { lat: p.lat, lon: p.lon, onGround: p.onGround } : null), [p]);
  const map = useAirportMap(fix);
  const selectAirport = useAirportSelectionStore((s) => s.selectAirport);
  const selectNearest = useAirportSelectionStore((s) => s.selectNearest);
  const [draft, setDraft] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    const icao = parseIcao(draft);
    if (!icao.ok) {
      setInputError('Enter a four-character ICAO code, e.g. LFPG.');
      return;
    }
    setInputError(null);
    setDraft('');
    selectAirport(icao.value);
  };

  const { airport } = map;
  return (
    <Card className={styles.root} aria-labelledby="airport-panel-title">
      <IconHeading icon="airport" id="airport-panel-title" variant="subtitle">
        Airport
      </IconHeading>
      <form className={styles.form} onSubmit={submit} aria-label="Choose airport">
        <Field
          label="ICAO code"
          validationState={inputError ? 'error' : 'none'}
          validationMessage={inputError}
        >
          <Input
            className={styles.input}
            value={draft}
            maxLength={4}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            onChange={(_, data) => {
              setDraft(data.value.toUpperCase());
            }}
          />
        </Field>
        <Button className={styles.button} type="submit" appearance="primary">
          Show
        </Button>
        {map.mode === 'manual' ? (
          <Button className={styles.button} onClick={selectNearest}>
            Nearest airport
          </Button>
        ) : null}
      </form>

      <div role="status">
        {map.status === 'loading' ? (
          <Spinner
            size="tiny"
            label={`Loading ${map.icao ?? 'nearest airport'}… The first load of an airport can take up to a minute while the public map-data server is busy.`}
            labelPosition="after"
          />
        ) : null}
        {map.status === 'error' ? <Body1 className={styles.caution}>{map.error}</Body1> : null}
        {map.status === 'idle' && map.mode === 'auto' ? (
          <Caption1 className={styles.muted}>
            The nearest airport is shown automatically while the aircraft is on the ground.
          </Caption1>
        ) : null}
        {map.stale ? (
          <Caption1 className={styles.caution}>
            Showing cached data: the airport data provider is unavailable.
          </Caption1>
        ) : null}
      </div>

      {airport ? (
        <>
          <div className={styles.heading}>
            <Body1 as="h3" className={styles.mono}>
              <strong>{airport.icao}</strong>
              {airport.iata ? ` / ${airport.iata}` : ''}
            </Body1>
            <Body1>{airport.name}</Body1>
            {airport.elevationFt !== null ? (
              <Caption1 className={styles.muted}>
                Elevation {formatLength(airport.elevationFt)} ft
              </Caption1>
            ) : null}
            {map.mode === 'auto' ? <Caption1 className={styles.muted}>(nearest)</Caption1> : null}
          </div>
          {airport.runways.length > 0 ? (
            <ul className={styles.runways} aria-label="Runways">
              {airport.runways.map((runway) => (
                <li key={runway.id}>
                  <Body1 className={styles.mono}>
                    RWY {runway.name} · {formatLength(runway.lengthM)} m ×{' '}
                    {formatLength(runway.widthM)} m
                  </Body1>
                </li>
              ))}
            </ul>
          ) : null}
          {airport.quality.warnings.map((warning) => (
            <Caption1 key={warning} className={styles.caution}>
              Data quality: {warning}
            </Caption1>
          ))}
          {airport.hotspots.length === 0 ? (
            <Caption1 className={styles.muted}>
              No hotspot data from this source: check the official aerodrome chart.
            </Caption1>
          ) : null}
          <Caption1 className={styles.muted}>
            Data {airport.source.attribution}, retrieved{' '}
            {new Date(airport.source.fetchedAt).toLocaleDateString()}. Not for real-world
            navigation.
          </Caption1>
        </>
      ) : null}
    </Card>
  );
}
