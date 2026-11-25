import { mergeClasses } from '@fluentui/react-components';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ADIRS, ADIRS_OPTIONS, WIPERS, WIPER_OPTIONS } from '../models/overhead';
import { AirCondPanel } from './AirCondPanel';
import { AntiIcePanel } from './AntiIcePanel';
import { CabinPressPanel } from './CabinPressPanel';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { ElecPanel } from './ElecPanel';
import { FirePanel } from './FirePanel';
import { FuelPanel } from './FuelPanel';
import { GuardDialog } from './GuardDialog';
import { HydPanel } from './HydPanel';
import { IntLightsPanel } from './IntLightsPanel';
import { RotaryControl } from './RotaryControl';
import { useControlStyles } from './control-styles';

/**
 * Flight Deck › Overhead, placed as on the A320 overhead so pilots find each panel by habit:
 * ADIRS and WIPERS on the left; FIRE, HYD, FUEL, ELEC, AIR COND, ANTI ICE with CABIN PRESS, and INT LT down
 * the centre. Pushbuttons are lit exactly as the aircraft lights them.
 */
export function OverheadPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { overhead } = systems;

  return (
    <div className={mergeClasses(control.overheadLayout, control.compactCards)}>
      {/* Left of the overhead: ADIRS on top, wipers at the bottom. */}
      <div className={control.columnStack}>
        {can('overhead') ? (
          <ControlPanel title="ADIRS" id="adirs-title">
            <div className={control.rotaryRow}>
              {ADIRS.map(({ id, label, name }) => (
                <RotaryControl
                  key={id}
                  label={label}
                  accessibleLabel={name}
                  options={ADIRS_OPTIONS}
                  value={overhead.adirs[id]}
                  protectFirst
                  lifecycle={commands.lifecycle([`adirs.${id}`])}
                  onSelect={(mode) => {
                    commands.send({ type: 'adirs.mode', adirs: id, mode });
                  }}
                />
              ))}
            </div>
          </ControlPanel>
        ) : null}
        {can('overhead') ? (
          <ControlPanel title="WIPERS" id="wipers-title">
            <div className={control.rotaryRow}>
              {WIPERS.map(({ id, label, name }) => (
                <RotaryControl
                  key={id}
                  label={label}
                  accessibleLabel={name}
                  options={WIPER_OPTIONS}
                  value={overhead.wipers[id]}
                  lifecycle={commands.lifecycle([`wiper.${id}`])}
                  onSelect={(speed) => {
                    commands.send({ type: 'wiper.set', wiper: id, speed });
                  }}
                />
              ))}
            </div>
          </ControlPanel>
        ) : null}
      </div>
      {/* Centre column, top to bottom as in the aircraft. */}
      <div className={control.overheadCentre}>
        <div className={control.overheadCentreGrid}>
          {can('engines') || can('apu') ? (
            <ControlPanel title="FIRE" id="fire-title">
              <FirePanel systems={systems} commands={commands} can={can} />
            </ControlPanel>
          ) : null}
          {can('overhead') ? <HydPanel overhead={overhead} commands={commands} /> : null}
          {can('fuelSystem') ? <FuelPanel overhead={overhead} commands={commands} /> : null}
          {can('elecSystem') ? <ElecPanel overhead={overhead} commands={commands} /> : null}
          {can('bleedSystem') ? <AirCondPanel overhead={overhead} commands={commands} /> : null}
          <div className={control.cardRow}>
            {can('overhead') ? <AntiIcePanel overhead={overhead} commands={commands} /> : null}
            {can('overhead') ? (
              <CabinPressPanel
                pressure={overhead.cabinPressure}
                lights={overhead.lights}
                commands={commands}
              />
            ) : null}
          </div>
          {can('lighting') ? <IntLightsPanel systems={systems} commands={commands} /> : null}
        </div>
      </div>
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
