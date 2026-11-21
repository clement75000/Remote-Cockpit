import type { AircraftCommand } from '@remote-cockpit/domain';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  ADIRS,
  ADIRS_OPTIONS,
  ANTI_ICE,
  BATTERIES,
  FUEL_PUMPS,
  OFF_AUTO_OPTIONS,
  PACKS,
  PROBE_HEAT_OPTIONS,
  WIPERS,
  WIPER_OPTIONS,
  type Labelled,
} from '../models/overhead';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/**
 * Flight Deck › Overhead: the preflight panels, top to bottom as on the A320 overhead — ADIRS,
 * electrical, fuel, air conditioning, anti-ice and wipers.
 */
export function OverheadPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { overhead } = systems;

  /** A row of two-position pushbuttons, each read back from `isOn`. */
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
    <div className={control.panels}>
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
          {BATTERIES.map(({ id, label, name }) => (
            <SwitchControl
              key={id}
              label={label}
              accessibleLabel={name}
              options={OFF_AUTO_OPTIONS}
              value={overhead.batteries[id] ? 'auto' : 'off'}
              lifecycle={commands.lifecycle([`elec.${id}`])}
              onSelect={(position) => {
                commands.send({ type: 'elec.battery', battery: id, on: position === 'auto' });
              }}
            />
          ))}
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
      {can('fuelSystem') ? (
        <ControlPanel title="FUEL" id="fuel-title">
          {onOffSwitches(
            FUEL_PUMPS,
            (id) => `fuel.${id}`,
            (id) => overhead.fuelPumps[id],
            (pump, on) => ({ type: 'fuel.pump', pump, on }),
          )}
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
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
