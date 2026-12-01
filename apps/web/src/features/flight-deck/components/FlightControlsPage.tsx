import { mergeClasses } from '@fluentui/react-components';
import { FitHeight } from '../../../shared/components/FitHeight';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { useSurfaceMoving } from '../hooks/use-surface-moving';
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
import { EnginesCard } from './EnginesCard';
import { FlapsIndicator } from './FlapsIndicator';
import { GuardDialog } from './GuardDialog';
import { TransitBadge } from './TransitBadge';
import { LandingGearPanel } from './LandingGearPanel';
import { SpoilerIndicator } from './SpoilerIndicator';
import { SwitchControl } from './SwitchControl';
import { ThrustPanel } from './ThrustPanel';
import { TrimPanel } from './TrimPanel';
import { useControlStyles } from './control-styles';
import { CardDensityContext, PanelMaterial } from '../../../shared/components/Card';

/**
 * Flight Deck › Flight controls: the pedestal and the centre panel — thrust levers, speed brake,
 * flaps, trims, landing gear and brakes. The quadrant takes the left column; beside it, in their
 * own block, speed brake and pitch trim, then flaps and rudder trim. Under both, one row like
 * the A320 centre panel: the gear lever with its leg lights, and the brakes. Everything fits a
 * tablet in landscape (1180 × 820) without scrolling.
 */
export function FlightControlsPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  const flapsMoving = useSurfaceMoving(systems?.flightControls.flapsSurface ?? 0);
  if (!systems) return <ControlsUnavailable />;
  const { thrustLevers, speedbrake, flaps, pitchTrim, rudderTrim, landingGear } =
    systems.flightControls;
  const handleStep = speedbrakeStep(speedbrake.handle);

  return (
    <FitHeight>
      <CardDensityContext.Provider value="compact">
        {/* The pedestal and centre panel share the overhead's paint; their lettering is lit by
            the main panel and pedestal integral lighting, not by OVHD INTEG LT. */}
        <PanelMaterial texture="a320" integral={systems.panelLights.integMainPanel}>
          <div className={mergeClasses(control.grid3, control.quadrantSpan3)}>
            <ThrustPanel levers={thrustLevers} pitchTrim={pitchTrim} commands={commands} />
            {/* Everything beside the quadrant, so THRUST LEVERS gets the page's full height. */}
            <div className={control.besideTall} data-fctl="">
              {/* AUTO BRK in the room SPEED BRAKE leaves on its row. */}
              <div className={mergeClasses(control.fctlRow, control.fctlRowEven, control.fctlPair)}>
                <ControlPanel title="SPEED BRAKE" id="speedbrake-title">
                  {/* HANDLE and GND SPLR on one line, keys on one baseline; the drawing after them. */}
                  <div className={control.speedbrakeLine}>
                    <SwitchControl
                      label="HANDLE"
                      accessibleLabel="Speed brake handle"
                      options={SPEEDBRAKE_OPTIONS}
                      value={handleStep}
                      {...(handleStep === null
                        ? { note: `${String(Math.round(speedbrake.handle))} %` }
                        : {})}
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
                    <SpoilerIndicator
                      handle={speedbrake.handle}
                      armed={speedbrake.groundSpoilersArmed}
                    />
                  </div>
                </ControlPanel>
                {can('brakes') ? (
                  <BrakePanels ground={systems.ground} commands={commands} only="auto" />
                ) : null}
              </div>
              <div className={mergeClasses(control.fctlRow, control.fctlPair)}>
                <ControlPanel title="FLAPS" id="flaps-title">
                  <div className={mergeClasses(control.inlineIndicator, control.indicatorRight)}>
                    <SwitchControl
                      label="FLAPS"
                      accessibleLabel="Flaps lever"
                      hideLabel
                      options={FLAPS_OPTIONS}
                      value={flaps}
                      lifecycle={commands.lifecycle(['flaps'])}
                      onSelect={(position) => {
                        commands.send({ type: 'flaps.set', position });
                      }}
                    />
                    <FlapsIndicator
                      surface={systems.flightControls.flapsSurface}
                      lever={flaps}
                      moving={flapsMoving}
                    />
                  </div>
                  {flapsMoving ? <TransitBadge what="Flaps" /> : null}
                </ControlPanel>
                {/* PARK BRK and A/SKID fill the room beside FLAPS and under RUDDER TRIM. */}
                {can('brakes') ? (
                  <BrakePanels ground={systems.ground} commands={commands} only="park" />
                ) : null}
              </div>
              {/* Two columns to the bottom: PITCH TRIM then ENGINES; RUDDER TRIM, A/SKID, then LDG GEAR
            at the bottom right, beside ENGINES (start and taxi controls together). The last card
            of each column grows, so ENGINES and LDG GEAR end on one bottom edge. */}
              <div className={mergeClasses(control.fctlRow, control.fctlRowEven, control.fctlPair)}>
                <div className={mergeClasses(control.fctlStack, control.fctlFill)}>
                  <TrimPanel
                    pitch={pitchTrim}
                    rudder={rudderTrim}
                    commands={commands}
                    only="pitch"
                  />
                  {can('engines') ? (
                    <EnginesCard
                      engines={systems.engines}
                      fire={systems.fire}
                      commands={commands}
                    />
                  ) : null}
                </div>
                <div className={mergeClasses(control.fctlStack, control.fctlFill)}>
                  <TrimPanel
                    pitch={pitchTrim}
                    rudder={rudderTrim}
                    commands={commands}
                    only="rudder"
                  />
                  {can('brakes') ? (
                    <BrakePanels ground={systems.ground} commands={commands} only="antiskid" />
                  ) : null}
                  <LandingGearPanel gear={landingGear} commands={commands} />
                </div>
              </div>
            </div>
            <GuardDialog
              request={commands.guardRequest}
              onConfirm={commands.confirmGuard}
              onCancel={commands.cancelGuard}
            />
          </div>
        </PanelMaterial>
      </CardDensityContext.Provider>
    </FitHeight>
  );
}
