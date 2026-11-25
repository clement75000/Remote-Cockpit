import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { AUTOBRAKE_OPTIONS } from '../models/overhead';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';

export interface BrakePanelsProps {
  readonly ground: NonNullable<SystemsDto>['ground'];
  readonly commands: FlightDeckCommands;
  /** One card only, for pages that place the brakes apart; all three when omitted. */
  readonly only?: 'park' | 'auto' | 'antiskid';
}

/**
 * Parking brake, autobrake and anti-skid, each in its own card so the page grid lays them
 * out under the pedestal in one row, wrapping when narrow. The card title names each switch.
 */
export function BrakePanels({ ground, commands, only }: BrakePanelsProps) {
  const show = (card: NonNullable<BrakePanelsProps['only']>) => only === undefined || only === card;
  return (
    <>
      {show('park') ? (
        <ControlPanel title="PARK BRK" id="parking-brake-title">
          <SwitchControl
            label="PARKING BRAKE"
            hideLabel
            accessibleLabel="Parking brake"
            options={ON_OFF_OPTIONS}
            value={onOff(ground.parkingBrake)}
            lifecycle={commands.lifecycle(['ground.parkingBrake'])}
            onSelect={(position) => {
              commands.send({ type: 'ground.parkingBrake', on: position === 'on' });
            }}
          />
        </ControlPanel>
      ) : null}
      {show('auto') ? (
        <ControlPanel title="AUTO BRK" id="autobrake-title">
          <SwitchControl
            stretch
            label="AUTO BRK"
            hideLabel
            accessibleLabel="Autobrake"
            options={AUTOBRAKE_OPTIONS}
            value={ground.autobrake}
            lifecycle={commands.lifecycle(['brakes.autobrake'])}
            onSelect={(mode) => {
              commands.send({ type: 'brakes.autobrake', mode });
            }}
          />
        </ControlPanel>
      ) : null}
      {show('antiskid') ? (
        <ControlPanel title="A/SKID & N/W STRG" id="antiskid-title">
          <SwitchControl
            label="A/SKID & N/W STRG"
            hideLabel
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
    </>
  );
}
