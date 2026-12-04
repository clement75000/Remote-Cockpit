import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { EXTERIOR_LIGHTS, lightOptions } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { DualToggleSwitch } from './DualToggleSwitch';
import { ToggleSwitchControl } from './ToggleSwitch';

const useStyles = makeStyles({
  /** The overhead EXT LT panel's switches, in its order, as many per row as fit. */
  /** Size container: four fixed columns once they fit. */
  container: { width: '100%', containerType: 'inline-size' },
  grid: {
    width: '100%',
    display: 'grid',
    // 6.5rem holds a switch and its widest legend (RETRACT): four per row instead of three.
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 6.5rem), 1fr))',
    gap: tokens.spacingHorizontalM,
    // Top-aligned: switch titles share one line (bottom-aligned, the 3-position switches pushed
    // their 2-position neighbours' titles ~30 px lower).
    alignItems: 'start',
    // As on the overhead: STROBE, BEACON, WING, NAV & LOGO, then RWY TURN OFF, LAND (L under
    // BEACON, R under WING) and NOSE. Never more than four columns.
    '@container (min-width: 25rem)': { gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' },
    // Two columns (a phone): each switch centred in its column, not hugging its left edge.
    '@container (max-width: 24.99rem)': { justifyItems: 'center' },
  },
  pair: { gridColumn: 'span 2' },
});

export interface ExtLtPanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
}

/** Overhead EXT LT panel: STROBE, BEACON, WING, NAV & LOGO, RWY TURN OFF, LAND, NOSE. */
export function ExtLtPanel({ systems, commands }: ExtLtPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="EXT LT" id="ext-lt-title">
      <div className={styles.container}>
        <div className={styles.grid}>
          {EXTERIOR_LIGHTS.map(({ light, label, accessibleLabel, handle }) =>
            light === 'landing' ? (
              // L and R under one LAND bracket, as on the overhead: two columns.
              <div key={light} className={styles.pair}>
                <DualToggleSwitch
                  label={label}
                  accessibleLabel={accessibleLabel}
                  options={lightOptions(light)}
                  value={systems.lighting[light]}
                  lifecycle={commands.lifecycle([`lighting.${light}`])}
                  onSelect={(position) => {
                    commands.send({ type: 'lighting.set', light, position });
                  }}
                />
              </div>
            ) : (
              <ToggleSwitchControl
                key={light}
                handle={handle}
                label={label}
                accessibleLabel={accessibleLabel}
                options={lightOptions(light)}
                value={systems.lighting[light]}
                lifecycle={commands.lifecycle([`lighting.${light}`])}
                onSelect={(position) => {
                  commands.send({ type: 'lighting.set', light, position });
                }}
              />
            ),
          )}
        </div>
      </div>
    </ControlPanel>
  );
}
