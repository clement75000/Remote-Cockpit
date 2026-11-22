import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { EXTERIOR_LIGHTS, lightOptions } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/**
 * Flight Deck › Lighting (FR-FD-04): exterior lights in overhead order, one card per light so
 * each is found by its icon at a glance. Signs are on Cabin.
 */
export function LightingPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  return (
    <div className={control.compactPanels}>
      {EXTERIOR_LIGHTS.map(({ light, label, accessibleLabel, icon }) => (
        <ControlPanel key={light} title={label} id={`ext-lt-${light}-title`} icon={icon}>
          <SwitchControl
            label={label}
            accessibleLabel={accessibleLabel}
            hideLabel
            options={lightOptions(light)}
            value={systems.lighting[light]}
            lifecycle={commands.lifecycle([`lighting.${light}`])}
            onSelect={(position) => {
              commands.send({ type: 'lighting.set', light, position });
            }}
          />
        </ControlPanel>
      ))}
    </div>
  );
}
