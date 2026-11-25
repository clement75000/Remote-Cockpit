import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { INTERIOR_LIGHTS, lightOptions } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { IntegLtKnob } from './IntegLtKnob';
import { ToggleSwitchControl } from './ToggleSwitch';

export interface IntLightsPanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
}

/** Overhead INT LT panel: the OVHD INTEG LT knob, then ICE IND & STBY COMPASS, DOME and ANN LT. */
export function IntLightsPanel({ systems, commands }: IntLightsPanelProps) {
  return (
    <ControlPanel title="INT LT" id="int-lt-title">
      <IntegLtKnob panelLights={systems.panelLights} commands={commands} />
      {INTERIOR_LIGHTS.map(({ light, label, accessibleLabel }) => (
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
    </ControlPanel>
  );
}
