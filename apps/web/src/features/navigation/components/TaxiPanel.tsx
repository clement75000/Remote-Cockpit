import { Body1, Button, Caption1, Card, Field, Input } from '@fluentui/react-components';
import { useState, type SyntheticEvent } from 'react';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useAirportMap } from '../hooks/use-airport-map';
import { useTaxiClearance } from '../hooks/use-taxi-clearance';
import { useTaxiRouteStore } from '../state/taxi-route-store';
import { ClearancePad } from './ClearancePad';
import { useTaxiPanelStyles } from './taxi-panel-styles';
import { IconHeading } from '../../../shared/components/IconHeading';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { formatLength } from '../../../shared/format/units';
import { usePreferencesStore, type LengthUnit } from '../../../shared/state/preferences-store';

const routeLength = (metres: number, unit: LengthUnit): string =>
  unit === 'm' && metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : formatLength(metres, unit);

/**
 * Taxi assistant input (FR-NAV-05/06): the pilot types the ATC clearance, the app reads it back
 * and draws the route. The read-back lets the pilot catch a misunderstanding before moving.
 */
export function TaxiPanel() {
  const styles = useTaxiPanelStyles();
  const state = useAircraftState();
  const p = state.data?.position;
  const fix = p ? { lat: p.lat, lon: p.lon, onGround: p.onGround } : null;
  const airportMap = useAirportMap(fix);
  const active = useTaxiRouteStore((s) => s.active);
  const clearRoute = useTaxiRouteStore((s) => s.clearRoute);
  const clearance = useTaxiClearance();
  const [draft, setDraft] = useState('');
  const lengthUnit = usePreferencesStore((s) => s.lengthUnit);
  // Touch entry by default: the virtual keyboard would cover the map (docs/architecture/17 §8.4.2).
  const [typing, setTyping] = useState(false);

  const icao = airportMap.airport?.icao ?? null;
  const unavailable = !icao
    ? 'Select an airport first.'
    : !p
      ? 'Waiting for the aircraft position.'
      : null;

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (!icao || !p || draft.trim() === '') return;
    clearance.mutate({ icao, clearance: draft, from: { lat: p.lat, lon: p.lon } });
  };

  const route = active?.icao === icao ? active.route : null;
  return (
    <Card className={styles.root} aria-labelledby="taxi-panel-title">
      <div className={styles.header}>
        <IconHeading icon="taxi" id="taxi-panel-title" variant="subtitle">
          Taxi clearance
        </IconHeading>
        <UnitSwitch kind="length" />
      </div>
      {!typing ? (
        <ClearancePad
          airport={airportMap.airport}
          disabled={unavailable !== null}
          pending={clearance.isPending}
          onSet={(text) => {
            if (!icao || !p) return;
            clearance.mutate({ icao, clearance: text, from: { lat: p.lat, lon: p.lon } });
          }}
        />
      ) : null}
      <Button
        className={styles.button}
        appearance="subtle"
        onClick={() => {
          setTyping(!typing);
        }}
      >
        {typing ? 'Enter by touch instead' : '⌨ Type instead'}
      </Button>
      {typing ? (
        <form className={styles.form} onSubmit={submit} aria-label="Enter taxi clearance">
          <Field
            className={styles.field}
            label="ATC clearance"
            hint="e.g. TAXI VIA A A3 B HOLD SHORT 26L"
            validationState={clearance.isError ? 'error' : 'none'}
            validationMessage={clearance.isError ? clearance.error.message : null}
          >
            <Input
              value={draft}
              maxLength={200}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              onChange={(_, data) => {
                setDraft(data.value.toUpperCase());
              }}
            />
          </Field>
          <Button
            className={styles.button}
            type="submit"
            appearance="primary"
            disabled={unavailable !== null || draft.trim() === '' || clearance.isPending}
          >
            {clearance.isPending ? 'Resolving…' : 'Show route'}
          </Button>
          {route ? (
            <Button
              className={styles.button}
              onClick={() => {
                clearRoute();
                clearance.reset();
              }}
            >
              Clear route
            </Button>
          ) : null}
        </form>
      ) : null}
      {route && !typing ? (
        <Button
          className={styles.button}
          onClick={() => {
            clearRoute();
            clearance.reset();
          }}
        >
          Clear route
        </Button>
      ) : null}
      {clearance.isError && !typing ? (
        <Caption1 className={styles.warning}>{clearance.error.message}</Caption1>
      ) : null}
      {unavailable ? <Caption1 className={styles.muted}>{unavailable}</Caption1> : null}

      {route ? (
        <section aria-label="Cleared route">
          <Body1 block className={styles.readback}>
            {route.readback}
          </Body1>
          <ul className={styles.legs} aria-label="Route legs">
            {route.legs.map((leg, i) => (
              <li key={`${String(i)}-${leg.name ?? ''}`} className={styles.leg}>
                {leg.name ?? 'link'} {routeLength(leg.lengthM, lengthUnit)}
              </li>
            ))}
          </ul>
          <Caption1 block>
            {routeLength(route.lengthM, lengthUnit)} to {route.limit.label}
            {route.limit.estimated ? ' (estimated position)' : ''}
          </Caption1>
          {route.runwayCrossings.map((crossing) => (
            <Caption1
              block
              key={`${crossing.runway}-${String(crossing.alongM)}`}
              className={crossing.cleared ? styles.caution : styles.warning}
            >
              Crosses RWY {crossing.runway} after {routeLength(crossing.alongM, lengthUnit)}:{' '}
              {crossing.cleared ? 'crossing cleared' : 'NOT cleared, ask ATC'}
            </Caption1>
          ))}
          {route.warnings
            .filter((w) => !w.includes('crossing clearance'))
            .map((warning) => (
              <Caption1 block key={warning} className={styles.caution}>
                {warning}
              </Caption1>
            ))}
          <Caption1 block className={styles.muted}>
            Advisory only: follow ATC instructions and the official chart.
          </Caption1>
        </section>
      ) : null}
    </Card>
  );
}
