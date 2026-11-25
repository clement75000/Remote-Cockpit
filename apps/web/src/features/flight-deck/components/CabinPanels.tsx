import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CABIN_SIGNS, lightOptions } from '../models/panels';
import { CallsPanel, OxygenPanel } from './CallsOxygenPanels';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/** Cabin cards on the Lights page: signs, calls to the cabin crew and the crew oxygen supply. */
export function CabinPanels({ className }: { readonly className?: string }) {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { overhead } = systems;

  return (
    <div className={className ?? control.panels}>
      {can('lighting') ? (
        <ControlPanel title="SIGNS · INT LT" id="signs-title">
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
        </ControlPanel>
      ) : null}
      {can('overhead') ? <CallsPanel overhead={overhead} commands={commands} /> : null}
      {can('overhead') ? <OxygenPanel overhead={overhead} commands={commands} /> : null}
    </div>
  );
}
