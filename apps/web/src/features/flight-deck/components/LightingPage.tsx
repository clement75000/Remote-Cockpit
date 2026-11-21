import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { EXTERIOR_LIGHTS, lightOptions, type LightSwitch } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/** Flight Deck › Lighting (FR-FD-04): exterior lights, overhead order. Signs are on Cabin. */
export function LightingPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  const panel = (title: string, id: string, switches: readonly LightSwitch[]) => (
    <ControlPanel title={title} id={id}>
      {switches.map(({ light, label, accessibleLabel }) => (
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
  );

  return <div className={control.panels}>{panel('EXT LT', 'ext-lt-title', EXTERIOR_LIGHTS)}</div>;
}
