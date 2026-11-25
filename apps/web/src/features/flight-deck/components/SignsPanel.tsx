import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CABIN_SIGNS, lightOptions } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { ToggleSwitchControl } from './ToggleSwitch';

/** The three signs spread over the card in equal columns, titles on one line (was bunched left). */
const useStyles = makeStyles({
  grid: {
    width: '100%',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 7rem), 1fr))',
    columnGap: tokens.spacingHorizontalXL,
    rowGap: tokens.spacingVerticalM,
    alignItems: 'start',
  },
});

export interface SignsPanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
}

/** Overhead SIGNS panel, under INT LT: SEAT BELTS, NO SMOKING, EMER EXIT LT. */
export function SignsPanel({ systems, commands }: SignsPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="SIGNS" id="signs-title">
      <div className={styles.grid}>
        {CABIN_SIGNS.map(({ light, label, accessibleLabel }) => (
          <ToggleSwitchControl
            key={light}
            label={label}
            accessibleLabel={accessibleLabel}
            options={lightOptions(light)}
            value={systems.lighting[light]}
            lifecycle={commands.lifecycle([`lighting.${light}`])}
            onSelect={(position) => {
              commands.send({ type: 'lighting.set', light, position });
            }}
          />
        ))}
      </div>
    </ControlPanel>
  );
}
