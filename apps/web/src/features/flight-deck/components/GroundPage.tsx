import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { AUTOBRAKE_OPTIONS } from '../models/overhead';
import { DOORS, DOOR_OPTIONS, ON_OFF_OPTIONS, onOff } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/**
 * Brakes (parking, autobrake, anti-skid: Aircraft › BRAKES) or doors (Airport › SERVICES), FR-FD-08.
 * One component, two pages: the parking brake belongs with the aircraft, the doors with the
 * ground services (docs/architecture/17 §3.2).
 */
export function GroundPage({ part }: { readonly part: 'brakes' | 'doors' }) {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { ground } = systems;

  return (
    <div className={control.panels}>
      {part === 'brakes' && can('brakes') ? (
        <ControlPanel title="BRAKES" id="brakes-title">
          <SwitchControl
            label="PARKING BRAKE"
            accessibleLabel="Parking brake"
            options={ON_OFF_OPTIONS}
            value={onOff(ground.parkingBrake)}
            lifecycle={commands.lifecycle(['ground.parkingBrake'])}
            onSelect={(position) => {
              commands.send({ type: 'ground.parkingBrake', on: position === 'on' });
            }}
          />
          <SwitchControl
            label="AUTO BRK"
            accessibleLabel="Autobrake"
            options={AUTOBRAKE_OPTIONS}
            value={ground.autobrake}
            lifecycle={commands.lifecycle(['brakes.autobrake'])}
            onSelect={(mode) => {
              commands.send({ type: 'brakes.autobrake', mode });
            }}
          />
          <SwitchControl
            label="A/SKID & N/W STRG"
            accessibleLabel="Anti-skid and nose wheel steering"
            options={ON_OFF_OPTIONS}
            value={onOff(ground.antiskid)}
            lifecycle={commands.lifecycle(['brakes.antiskid'])}
            onSelect={(position) => {
              commands.send({ type: 'brakes.antiskid', on: position === 'on' });
            }}
          />
        </ControlPanel>
      ) : null}
      {part === 'doors' && can('doors') ? (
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
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
