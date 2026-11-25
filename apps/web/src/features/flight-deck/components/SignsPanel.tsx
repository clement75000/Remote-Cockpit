import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CABIN_SIGNS, lightOptions } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

export interface SignsPanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
}

/** Overhead SIGNS panel, under INT LT: SEAT BELTS, NO SMOKING, EMER EXIT LT. */
export function SignsPanel({ systems, commands }: SignsPanelProps) {
  const control = useControlStyles();
  return (
    <ControlPanel title="SIGNS" id="signs-title">
      <div className={control.row}>
        {CABIN_SIGNS.map(({ light, label, accessibleLabel }) => (
          <SwitchControl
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
