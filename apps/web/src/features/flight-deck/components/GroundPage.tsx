import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { DOORS, DOOR_OPTIONS } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GroundServicesPanel } from './GroundServicesPanel';
import { GuardDialog } from './GuardDialog';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/**
 * Airport › SERVICES: the doors (FR-FD-08) and the ground services (jet bridge, GPU, baggage and
 * catering trucks). The brakes are on Aircraft › F/CTL.
 */
export function GroundPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { ground } = systems;

  return (
    <div className={control.panels}>
      {can('doors') ? (
        <ControlPanel title="DOORS" id="doors-title">
          <p className={control.notice}>Doors operate only when stopped on the ground.</p>
          {DOORS.map(({ door, label, name }) => {
            const position = ground.doors[door];
            return (
              <SwitchControl
                key={door}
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
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
