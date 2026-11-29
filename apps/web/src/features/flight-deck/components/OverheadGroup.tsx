import { mergeClasses } from '@fluentui/react-components';
import { assertNever, type SystemsDto } from '@remote-cockpit/shared';
import type { ReactNode } from 'react';
import type { useCapability } from '../hooks/use-cockpit';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ADIRS, ADIRS_OPTIONS, WIPERS, WIPER_OPTIONS } from '../models/overhead';
import type { OverheadTab } from '../models/overhead-tabs';
import { AdirsPanel } from './AdirsPanel';
import { AirCondPanel } from './AirCondPanel';
import { AntiIcePanel } from './AntiIcePanel';
import { CallsPanel, OxygenPanel } from './CallsOxygenPanels';
import { ApuPanel } from './ApuPanel';
import { CabinPressPanel } from './CabinPressPanel';
import { ControlPanel } from './ControlPanel';
import { ElecPanel } from './ElecPanel';
import { ExtLtPanel } from './ExtLtPanel';
import { FirePanel } from './FirePanel';
import { FuelPanel } from './FuelPanel';
import { HydPanel } from './HydPanel';
import { IntLightsPanel } from './IntLightsPanel';
import { RotaryControl } from './RotaryControl';
import { SignsPanel } from './SignsPanel';
import { useControlStyles } from './control-styles';

export interface OverheadGroupProps {
  readonly tab: OverheadTab;
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
  readonly can: ReturnType<typeof useCapability>;
  /** The page's camera shortcut, for the card that carries it (ADIRS on FIRE/FUEL). */
  readonly camera?: ReactNode;
}

/** The panels of one OVHD page, in overhead order. */
export function OverheadGroup({ tab, systems, commands, can, camera }: OverheadGroupProps) {
  const control = useControlStyles();
  const { overhead } = systems;
  switch (tab) {
    case 'adirs':
      // As on the overhead: ADIRS on the left; FIRE, HYD and FUEL stacked on the right. Each
      // overhead panel is its own card.
      return (
        <div className={control.overheadMain}>
          <div className={control.groupStack}>
            {can('overhead') ? (
              <AdirsPanel
                overhead={overhead}
                commands={commands}
                actions={camera}
                knob={(id) => {
                  const unit = ADIRS.find((a) => a.id === id);
                  return (
                    <RotaryControl
                      label={unit?.label ?? id}
                      accessibleLabel={unit?.name ?? id}
                      knob="skirt"
                      options={ADIRS_OPTIONS}
                      value={overhead.adirs[id]}
                      protectFirst
                      hideLabel
                      compact
                      lifecycle={commands.lifecycle([`adirs.${id}`])}
                      onSelect={(mode) => {
                        commands.send({ type: 'adirs.mode', adirs: id, mode });
                      }}
                    />
                  );
                }}
              />
            ) : null}
          </div>
          <div className={control.groupStack}>
            {can('engines') || can('apu') ? (
              <ControlPanel title="FIRE" sideTitle id="fire-title">
                <FirePanel systems={systems} commands={commands} can={can} />
              </ControlPanel>
            ) : null}
            {can('overhead') ? <HydPanel overhead={overhead} commands={commands} /> : null}
            {can('fuelSystem') ? <FuelPanel overhead={overhead} commands={commands} /> : null}
          </div>
        </div>
      );
    case 'elecAir':
      // ELEC with AIR COND under it, as on the overhead; both need the full width. On ultrawide
      // screens they sit side by side instead of each spreading its keys over 2400 px.
      return (
        <div className={control.elecAir}>
          {can('elecSystem') ? <ElecPanel overhead={overhead} commands={commands} /> : null}
          {can('bleedSystem') ? <AirCondPanel overhead={overhead} commands={commands} /> : null}
        </div>
      );
    case 'pressLt':
      // The overhead's lower part: OXYGEN, CALLS and WIPER on the left; ANTI ICE | CABIN PRESS,
      // then the lights. Each panel is its own card.
      return (
        <div className={control.overheadLower}>
          <div className={control.groupStack}>
            {can('overhead') ? <OxygenPanel overhead={overhead} commands={commands} /> : null}
            {can('overhead') ? <CallsPanel overhead={overhead} commands={commands} /> : null}
            {can('overhead') ? (
              <ControlPanel title="WIPERS" id="wipers-title">
                <div className={control.rotaryRow}>
                  {WIPERS.map(({ id, label, name }) => (
                    <RotaryControl
                      key={id}
                      label={label}
                      accessibleLabel={name}
                      knob="skirt"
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
          <div className={control.lightsColumn}>
            {/* As on the overhead: ANTI ICE, APU and EXT LT in the middle; CABIN PRESS, then INT LT
                over SIGNS on the right (INT LT gets the width of its single row). */}
            <div className={control.pressLtColumns}>
              <div className={mergeClasses(control.groupStack, control.fillLast)}>
                {can('overhead') ? <AntiIcePanel overhead={overhead} commands={commands} /> : null}
                {can('apu') ? <ApuPanel apu={systems.apu} commands={commands} /> : null}
                {can('lighting') ? <ExtLtPanel systems={systems} commands={commands} /> : null}
              </div>
              <div className={mergeClasses(control.groupStack, control.fillLast)}>
                {can('overhead') ? (
                  <CabinPressPanel
                    pressure={overhead.cabinPressure}
                    lights={overhead.lights}
                    commands={commands}
                  />
                ) : null}
                {can('lighting') ? <IntLightsPanel systems={systems} commands={commands} /> : null}
                {can('lighting') ? <SignsPanel systems={systems} commands={commands} /> : null}
              </div>
            </div>
          </div>
        </div>
      );
    default:
      return assertNever(tab);
  }
}
