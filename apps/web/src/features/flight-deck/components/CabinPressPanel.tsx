import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  MAN_VS_KEYS,
  MODE_SEL_OPTIONS,
  formatLandingElevation,
  landingElevationAfter,
} from '../models/atc';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { CommandStatus } from './CommandStatus';
import { ControlGroup } from './ControlGroup';
import { ControlPanel } from './ControlPanel';
import { StepControl } from './StepControl';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

export interface CabinPressPanelProps {
  readonly pressure: NonNullable<SystemsDto>['overhead']['cabinPressure'];
  /** FUEL X FEED, shown beside DITCHING. */
  readonly crossfeed: boolean;
  readonly commands: FlightDeckCommands;
}

/** Overhead CABIN PRESS panel: automatic settings, manual control, and ditching. */
export function CabinPressPanel({ pressure, crossfeed, commands }: CabinPressPanelProps) {
  const control = useControlStyles();
  const elevation = pressure.landingElevation;
  const turn = (direction: 1 | -1) => () => {
    commands.send({
      type: 'press.landingElevation',
      elevation: landingElevationAfter(elevation, direction),
    });
  };
  return (
    <ControlPanel title="CABIN PRESS" id="cabin-press-title">
      <CommandStatus
        className={control.stepRow}
        lifecycle={commands.lifecycle(['press.landingElevation'])}
        control="Landing elevation"
      >
        <StepControl
          label="LDG ELEV"
          name="Landing elevation"
          value={formatLandingElevation(elevation)}
          onDecrease={elevation === null ? null : turn(-1)}
          onIncrease={elevation !== null && elevation >= 14_000 ? null : turn(1)}
        />
      </CommandStatus>
      <ControlGroup title="MANUAL CONTROL">
        <SwitchControl
          label="MODE SEL"
          accessibleLabel="Cabin pressure mode selector"
          options={MODE_SEL_OPTIONS}
          value={pressure.modeSelAuto ? 'auto' : 'man'}
          lifecycle={commands.lifecycle(['press.modeSel'])}
          onSelect={(mode) => {
            commands.send({ type: 'press.modeSel', auto: mode === 'auto' });
          }}
        />
        <div className={control.column}>
          <span className={control.legend} aria-hidden="true">
            MAN V/S CTL
          </span>
          <CommandStatus
            lifecycle={commands.lifecycle(['press.manVs'])}
            control="Manual V/S control"
            className={control.row}
          >
            <div role="group" aria-label="Manual vertical speed control" className={control.row}>
              {MAN_VS_KEYS.map(({ direction, label }) => (
                <button
                  key={direction}
                  type="button"
                  className={control.button}
                  aria-pressed={pressure.manVs === direction}
                  aria-label={`Manual V/S control ${label}`}
                  disabled={pressure.modeSelAuto}
                  onClick={() => {
                    commands.send({ type: 'press.manVs', direction });
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </CommandStatus>
        </div>
        {pressure.modeSelAuto ? (
          <p className={control.notice}>MAN V/S CTL works with MODE SEL on MAN.</p>
        ) : null}
      </ControlGroup>
      <SwitchControl
        label="DITCHING"
        accessibleLabel="Ditching"
        options={ON_OFF_OPTIONS}
        value={onOff(pressure.ditching)}
        lifecycle={commands.lifecycle(['press.ditching'])}
        onSelect={(position) => {
          commands.send({ type: 'press.ditching', on: position === 'on' });
        }}
      />
      <SwitchControl
        label="X FEED"
        accessibleLabel="Fuel crossfeed"
        options={ON_OFF_OPTIONS}
        value={onOff(crossfeed)}
        lifecycle={commands.lifecycle(['fuel.crossfeed'])}
        onSelect={(position) => {
          commands.send({ type: 'fuel.crossfeed', on: position === 'on' });
        }}
      />
    </ControlPanel>
  );
}
