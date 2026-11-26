import { mergeClasses } from '@fluentui/react-components';
import { assertNever, type SystemsDto } from '@remote-cockpit/shared';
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
}

/** The panels of one OVHD page, in overhead order. */
export function OverheadGroup({ tab, systems, commands, can }: OverheadGroupProps) {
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
                knob={(id) => {
                  const unit = ADIRS.find((a) => a.id === id);
                  return (
                    <RotaryControl
                      label={unit?.label ?? id}
                      accessibleLabel={unit?.name ?? id}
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
              <ControlPanel title="FIRE" id="fire-title">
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
      // then EXT LT | APU | INT LT on the right. Each panel is its own card.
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
            {/* One grid for both rows when there is room: ANTI ICE & SIGNS end where EXT LT ends,
                CABIN PRESS starts where APU starts. Narrower, each row wraps on its own. */}
            <div className={control.lightsGrid}>
              <div className={mergeClasses(control.overheadRow, control.lightsRow)}>
                {/* SIGNS under ANTI ICE, in the room CABIN PRESS leaves beside them. */}
                <div className={mergeClasses(control.groupStack, control.fillLast)}>
                  {can('overhead') ? (
                    <AntiIcePanel overhead={overhead} commands={commands} />
                  ) : null}
                  {can('lighting') ? <SignsPanel systems={systems} commands={commands} /> : null}
                </div>
                {can('overhead') ? (
                  <CabinPressPanel
                    pressure={overhead.cabinPressure}
                    lights={overhead.lights}
                    commands={commands}
                  />
                ) : null}
              </div>
              <div className={mergeClasses(control.overheadRow, control.lightsRow)}>
                {can('lighting') ? (
                  <div className={control.rowWidest}>
                    <ExtLtPanel systems={systems} commands={commands} />
                  </div>
                ) : null}
                {can('apu') ? (
                  <div className={control.rowNarrow}>
                    <ApuPanel apu={systems.apu} commands={commands} />
                  </div>
                ) : null}
                {can('lighting') ? (
                  <div className={control.rowWide}>
                    <IntLightsPanel systems={systems} commands={commands} />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      );
    default:
      return assertNever(tab);
  }
}
