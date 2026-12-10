import { mergeClasses } from '@fluentui/react-components';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { DOORS, DOOR_OPTIONS } from '../models/panels';
import { AircraftGroundView } from './AircraftGroundView';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GroundServicesPanel } from './GroundServicesPanel';
import { GuardDialog } from './GuardDialog';
import { PushbackPanel } from './PushbackPanel';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/**
 * Airport › SERVICES: the aircraft seen from above with its doors, vehicles, fuel and boarding
 * (#117), the doors (FR-FD-08), the ground services (jet bridge, GPU, baggage and
 * catering trucks) and the pushback tug. The brakes are on Aircraft › F/CTL; the parking brake is
 * repeated under PUSHBACK. AIRCRAFT leads, two rows tall; the cards beside it share one row height.
 */
export function GroundPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { ground } = systems;

  return (
    <div className={mergeClasses(control.panels, control.panelsEven)}>
      <AircraftGroundView
        systems={systems}
        commands={commands}
        doorsControllable={can('doors')}
        servicesControllable={can('groundServices')}
      />
      {can('doors') ? (
        <ControlPanel title="DOORS" id="doors-title" top>
          <p className={control.notice}>Doors operate only when stopped on the ground.</p>
          {DOORS.map(({ door, label, name }) => {
            const position = ground.doors[door];
            return (
              <SwitchControl
                key={door}
                stretch
                label={label}
                accessibleLabel={name}
                options={DOOR_OPTIONS}
                value={position === 'moving' ? null : position}
                {...(position === 'moving' ? { note: 'MOVING' } : {})}
                lifecycle={commands.lifecycle([`door.${door}`])}
                onSelect={(target) => {
                  commands.send({ type: 'door.set', door, open: target === 'open' });
                }}
              />
            );
          })}
        </ControlPanel>
      ) : null}
      {can('groundServices') ? <GroundServicesPanel systems={systems} commands={commands} /> : null}
      {can('pushback') ? <PushbackPanel systems={systems} commands={commands} /> : null}
      <GuardDialog commands={commands} />
    </div>
  );
}
