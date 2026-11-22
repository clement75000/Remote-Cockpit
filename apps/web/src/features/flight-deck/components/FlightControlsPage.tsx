import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  ARM_OPTIONS,
  FLAPS_OPTIONS,
  SPEEDBRAKE_OPTIONS,
  speedbrakeHandle,
  speedbrakeStep,
} from '../models/flight-controls';
import { BrakePanels } from './BrakePanels';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { SwitchControl } from './SwitchControl';
import { ThrustPanel } from './ThrustPanel';
import { TrimPanel } from './TrimPanel';
import { useControlStyles } from './control-styles';

/**
 * Flight Deck › Flight controls: the pedestal — thrust levers, speed brake, flaps, trims and
 * brakes. The quadrant takes the left column; beside it, in their own block, speed brake and
 * pitch trim (the two tallest cards), then flaps and rudder trim, then the brake cards.
 */
export function FlightControlsPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { thrustLevers, speedbrake, flaps, pitchTrim, rudderTrim } = systems.flightControls;
  const handleStep = speedbrakeStep(speedbrake.handle);

  return (
    <div className={control.grid3}>
      <ThrustPanel levers={thrustLevers} commands={commands} />
      <div className={control.besideTall}>
        <ControlPanel title="SPEED BRAKE" id="speedbrake-title">
          <SwitchControl
            label="HANDLE"
            accessibleLabel="Speed brake handle"
            options={SPEEDBRAKE_OPTIONS}
            value={handleStep}
            {...(handleStep === null ? { note: `${String(Math.round(speedbrake.handle))} %` } : {})}
            lifecycle={commands.lifecycle(['speedbrake.handle'])}
            onSelect={(step) => {
              commands.send({ type: 'speedbrake.set', handle: speedbrakeHandle(step) });
            }}
          />
          <SwitchControl
            label="GND SPLR"
            accessibleLabel="Ground spoilers"
            options={ARM_OPTIONS}
            value={speedbrake.groundSpoilersArmed ? 'armed' : 'disarmed'}
            lifecycle={commands.lifecycle(['speedbrake.arm'])}
            onSelect={(position) => {
              commands.send({ type: 'speedbrake.arm', armed: position === 'armed' });
            }}
          />
        </ControlPanel>
        <TrimPanel pitch={pitchTrim} rudder={rudderTrim} commands={commands} only="pitch" />
        <ControlPanel title="FLAPS" id="flaps-title">
          <SwitchControl
            label="FLAPS"
            accessibleLabel="Flaps lever"
            options={FLAPS_OPTIONS}
            value={flaps}
            lifecycle={commands.lifecycle(['flaps'])}
            onSelect={(position) => {
              commands.send({ type: 'flaps.set', position });
            }}
          />
        </ControlPanel>
        <TrimPanel pitch={pitchTrim} rudder={rudderTrim} commands={commands} only="rudder" />
        {can('brakes') ? <BrakePanels ground={systems.ground} commands={commands} /> : null}
      </div>
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
