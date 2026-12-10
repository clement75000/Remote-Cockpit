import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { INTERIOR_LIGHTS, lightOptions } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { IntegLtKnob } from './IntegLtKnob';
import { ToggleSwitchControl } from './ToggleSwitch';

const useStyles = makeStyles({
  /**
   * Equal columns, so DOME and ANN LT sit under OVHD INTEG LT and ICE IND & STBY COMPASS (each
   * switch was as wide as its legend and ANN LT landed ~40 px off the column above it).
   */
  grid: {
    width: '100%',
    display: 'grid',
    // 7.5rem holds OVHD INTEG LT: two columns even on a phone's card.
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr))',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalM,
    alignItems: 'start',
    // The knob centres itself: shrink it to its legend, so OVHD INTEG LT starts on the column edge.
    '& > :first-child': { justifySelf: 'start' },
    // Two columns (a phone): each control centred in its column, not hugging its left edge.
    '@container (max-width: 24.99rem)': {
      justifyItems: 'center',
      '& > :first-child': { justifySelf: 'center' },
    },
    // As on the overhead, one row: OVHD INTEG LT, ICE IND & STBY COMPASS, the dome light, ANN LT.
    '@container (min-width: 25rem)': {
      gridTemplateColumns: 'repeat(4, max-content)',
      justifyContent: 'space-between',
      columnGap: tokens.spacingHorizontalS,
    },
  },
  /** Size container: the single row once it fits. */
  container: { width: '100%', containerType: 'inline-size' },
});

export interface IntLightsPanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
}

/** Overhead INT LT panel: the OVHD INTEG LT knob, then ICE IND & STBY COMPASS, DOME and ANN LT. */
export function IntLightsPanel({ systems, commands }: IntLightsPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="INT LT" id="int-lt-title">
      <div className={styles.container}>
        <div className={styles.grid}>
          <IntegLtKnob panelLights={systems.panelLights} commands={commands} />
          {INTERIOR_LIGHTS.map(({ light, label, accessibleLabel, handle }) => (
            <ToggleSwitchControl
              key={light}
              // One title height for all (ICE IND & STBY COMPASS takes two lines), each title on
              // its first line: titles and switches each sit on one line.
              twoLineTitle="top"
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
          ))}
        </div>
      </div>
    </ControlPanel>
  );
}
