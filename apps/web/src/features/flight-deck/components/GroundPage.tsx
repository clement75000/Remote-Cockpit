import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { DOORS, DOOR_OPTIONS, ON_OFF_OPTIONS, onOff } from '../models/panels';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/** Flight Deck › Ground (FR-FD-08): parking brake and doors. */
export function GroundPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { ground } = systems;

  return (
    <div className={control.panels}>
      {can('brakes') ? (
        <section className={control.panel} aria-labelledby="brakes-title">
          <h2 id="brakes-title" className={control.panelTitle}>
            BRAKES
          </h2>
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
        </section>
      ) : null}
      {can('doors') ? (
        <section className={control.panel} aria-labelledby="doors-title">
          <h2 id="doors-title" className={control.panelTitle}>
            DOORS
          </h2>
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
        </section>
      ) : null}
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
