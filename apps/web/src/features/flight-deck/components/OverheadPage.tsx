import { mergeClasses } from '@fluentui/react-components';
import type { AircraftCommand } from '@remote-cockpit/domain';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  ADIRS,
  ADIRS_OPTIONS,
  ANTI_ICE,
  BATTERIES,
  FUEL_PUMPS,
  PACKS,
  PROBE_HEAT_OPTIONS,
  WIPERS,
  WIPER_OPTIONS,
  type Labelled,
} from '../models/overhead';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { BATTERY_PB } from '../models/pushbuttons';
import { CabinPressPanel } from './CabinPressPanel';
import { ControlGroup } from './ControlGroup';
import { ControlPanel } from './ControlPanel';
import { IntLightsPanel } from './IntLightsPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonPair } from './PushbuttonPair';
import { SwitchControl } from './SwitchControl';
import { Voltmeter } from './Voltmeter';
import { useControlStyles } from './control-styles';

/** FUEL panel sections, left to right: left wing tank, centre tank transfer, right wing tank. */
const tank = (prefix: string, short: readonly [string, string]) =>
  FUEL_PUMPS.filter(({ id }) => id.startsWith(prefix)).map((pump, index) => ({
    ...pump,
    label: short[index] ?? pump.label,
  }));
const FUEL_TANKS = [
  { title: 'L TK PUMPS', pumps: tank('l', ['1', '2']) },
  { title: 'CTR TK XFR', pumps: tank('c', ['L', 'R']) },
  { title: 'R TK PUMPS', pumps: tank('r', ['1', '2']) },
] as const;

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
    <div className={mergeClasses(control.efisRow, control.compactCards)}>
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
      </div>
      <div className={control.columnStack}>
        {can('fuelSystem') ? (
          <ControlPanel title="FUEL" id="fuel-title">
            {FUEL_TANKS.map(({ title, pumps }) => (
              <ControlGroup key={title} title={title}>
                {onOffSwitches(
                  pumps,
                  (id) => `fuel.${id}`,
                  (id) => overhead.fuelPumps[id],
                  (pump, on) => ({ type: 'fuel.pump', pump, on }),
                )}
              </ControlGroup>
            ))}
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
      </div>
      <div className={control.columnStack}>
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
          <CabinPressPanel
            pressure={overhead.cabinPressure}
            crossfeed={overhead.fuelCrossfeed}
            commands={commands}
          />
        ) : null}
      </div>
      <div className={control.columnStack}>
        {can('lighting') ? <IntLightsPanel systems={systems} commands={commands} /> : null}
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
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
