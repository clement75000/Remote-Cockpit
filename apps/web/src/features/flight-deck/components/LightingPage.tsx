import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CABIN_SIGNS, EXTERIOR_LIGHTS, lightOptions, type LightSwitch } from '../models/panels';
import { ControlsUnavailable } from './ControlsUnavailable';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/** Flight Deck › Lighting (FR-FD-04): exterior lights and cabin signs, overhead order. */
export function LightingPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  const panel = (title: string, id: string, switches: readonly LightSwitch[]) => (
    <section className={control.panel} aria-labelledby={id}>
      <h2 id={id} className={control.panelTitle}>
        {title}
      </h2>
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
    </section>
  );

  return (
    <div className={control.panels}>
      {panel('EXT LT', 'ext-lt-title', EXTERIOR_LIGHTS)}
      {panel('SIGNS · INT LT', 'signs-title', CABIN_SIGNS)}
    </div>
  );
}
