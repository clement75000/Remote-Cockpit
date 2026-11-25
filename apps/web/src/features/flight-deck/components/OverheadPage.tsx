import { mergeClasses } from '@fluentui/react-components';
import type { AircraftCommand } from '@remote-cockpit/domain';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  ADIRS,
  ADIRS_OPTIONS,
  ANTI_ICE,
  BATTERIES,
  PACKS,
  PROBE_HEAT_OPTIONS,
  WIPERS,
  WIPER_OPTIONS,
  type Labelled,
} from '../models/overhead';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { BATTERY_PB } from '../models/pushbuttons';
import { CabinPressPanel } from './CabinPressPanel';
import { FuelPanel } from './FuelPanel';
import { ControlPanel } from './ControlPanel';
import { IntLightsPanel } from './IntLightsPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonPair } from './PushbuttonPair';
import { SwitchControl } from './SwitchControl';
import { Voltmeter } from './Voltmeter';
import { useControlStyles } from './control-styles';

/**
 * Flight Deck › Overhead: the panels in overhead order — ADIRS, ELEC, FUEL, AIR COND, ANTI ICE,
 * CABIN PRESS, INT LT and WIPERS — two per column, the columns stretched to one bottom line. Each card is
 * split into the sections of the real panel.
 */
export function OverheadPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { overhead } = systems;

  /** Two-position pushbuttons, each read back from `isOn`. */
  const onOffSwitches = <K extends string>(
    items: readonly Labelled<K>[],
    target: (id: K) => string,
    isOn: (id: K) => boolean,
    command: (id: K, on: boolean) => AircraftCommand,
  ) =>
    items.map(({ id, label, name }) => (
      <SwitchControl
        key={id}
        label={label}
        accessibleLabel={name}
        options={ON_OFF_OPTIONS}
        value={onOff(isOn(id))}
        lifecycle={commands.lifecycle([target(id)])}
        onSelect={(position) => {
          commands.send(command(id, position === 'on'));
        }}
      />
    ));

  const { externalPower } = overhead;
  return (
    <div className={mergeClasses(control.overheadLayout, control.compactCards)}>
      {/* Left of the overhead: ADIRS on top, wipers at the bottom. */}
      <div className={control.columnStack}>
        {can('overhead') ? (
          <ControlPanel title="ADIRS" id="adirs-title">
            {ADIRS.map(({ id, label, name }) => (
              <SwitchControl
                key={id}
                label={label}
                accessibleLabel={name}
                options={ADIRS_OPTIONS}
                value={overhead.adirs[id]}
                lifecycle={commands.lifecycle([`adirs.${id}`])}
                onSelect={(mode) => {
                  commands.send({ type: 'adirs.mode', adirs: id, mode });
                }}
              />
            ))}
          </ControlPanel>
        ) : null}
        {can('overhead') ? (
          <ControlPanel title="WIPERS" id="wipers-title">
            {WIPERS.map(({ id, label, name }) => (
              <SwitchControl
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
          </ControlPanel>
        ) : null}
      </div>
      {/* Centre column, top to bottom as in the aircraft. */}
      <div className={control.columnStack}>
        {can('fuelSystem') ? <FuelPanel overhead={overhead} commands={commands} /> : null}
        {can('elecSystem') ? (
          <ControlPanel title="ELEC" id="elec-title">
            <div className={control.elecBatRow}>
              <Voltmeter label="BAT 1" name="Battery 1" value={overhead.batteryVoltage.bat1} />
              <PushbuttonPair title="BAT" numbers={['1', '2']}>
                {BATTERIES.map(({ id, label, name }) => (
                  <PushbuttonControl
                    key={id}
                    label={label}
                    accessibleLabel={name}
                    spec={BATTERY_PB}
                    hideLabel
                    on={overhead.batteries[id]}
                    lights={overhead.lights.batteries[id]}
                    lifecycle={commands.lifecycle([`elec.${id}`])}
                    onToggle={(on) => {
                      commands.send({ type: 'elec.battery', battery: id, on });
                    }}
                  />
                ))}
              </PushbuttonPair>
              <Voltmeter label="BAT 2" name="Battery 2" value={overhead.batteryVoltage.bat2} />
            </div>
            <SwitchControl
              label="EXT PWR"
              accessibleLabel="External power"
              options={ON_OFF_OPTIONS}
              value={onOff(externalPower.on)}
              note={externalPower.available ? 'AVAIL' : 'NO GROUND POWER'}
              lifecycle={commands.lifecycle(['elec.externalPower'])}
              onSelect={(position) => {
                commands.send({ type: 'elec.externalPower', on: position === 'on' });
              }}
            />
          </ControlPanel>
        ) : null}
        {can('bleedSystem') ? (
          <ControlPanel title="AIR COND" id="aircond-title">
            {onOffSwitches(
              PACKS,
              (id) => `aircond.${id}`,
              (id) => overhead.packs[id],
              (pack, on) => ({ type: 'aircond.pack', pack, on }),
            )}
          </ControlPanel>
        ) : null}
        <div className={control.cardRow}>
          {can('overhead') ? (
            <ControlPanel title="ANTI ICE" id="anti-ice-title">
              {onOffSwitches(
                ANTI_ICE,
                (id) => `antiIce.${id}`,
                (id) => overhead.antiIce[id],
                (system, on) => ({ type: 'antiIce.set', system, on }),
              )}
              <SwitchControl
                label="PROBE/WINDOW HEAT"
                accessibleLabel="Probe and window heat"
                options={PROBE_HEAT_OPTIONS}
                value={overhead.probeWindowHeat ? 'on' : 'auto'}
                lifecycle={commands.lifecycle(['antiIce.probeWindowHeat'])}
                onSelect={(position) => {
                  commands.send({ type: 'antiIce.probeWindowHeat', on: position === 'on' });
                }}
              />
            </ControlPanel>
          ) : null}
          {can('overhead') ? (
            <CabinPressPanel pressure={overhead.cabinPressure} commands={commands} />
          ) : null}
        </div>
        {can('lighting') ? <IntLightsPanel systems={systems} commands={commands} /> : null}
      </div>
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
