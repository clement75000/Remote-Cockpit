import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { MAN_VS_KEYS, formatLandingElevation, landingElevationAfter } from '../models/atc';
import { DITCHING_PB, MODE_SEL_PB } from '../models/pushbuttons';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import { StepControl } from './StepControl';
import { useControlStyles } from './control-styles';

export interface CabinPressPanelProps {
  readonly pressure: NonNullable<SystemsDto>['overhead']['cabinPressure'];
  /** MODE SEL and DITCHING lenses, as lit in the aircraft. */
  readonly lights: NonNullable<SystemsDto>['overhead']['lights'];
  readonly commands: FlightDeckCommands;
}

const useStyles = makeStyles({
  line: {
    width: '100%',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalL,
  },
});

/** Overhead CABIN PRESS panel: automatic settings, manual control, and ditching. */
export function CabinPressPanel({ pressure, lights, commands }: CabinPressPanelProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const elevation = pressure.landingElevation;
  const turn = (direction: 1 | -1) => () => {
    commands.send({
      type: 'press.landingElevation',
      elevation: landingElevationAfter(elevation, direction),
    });
  };
  return (
    <ControlPanel title="CABIN PRESS" id="cabin-press-title">
      {/* One line, left to right as on the overhead: MAN V/S CTL, MODE SEL, LDG ELEV, DITCHING. */}
      <div className={styles.line}>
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
        <PushbuttonGroup title={['MODE SEL']}>
          <PushbuttonControl
            label="MODE SEL"
            accessibleLabel="Cabin pressure mode selector"
            spec={MODE_SEL_PB}
            hideLabel
            framed
            on={pressure.modeSelAuto}
            lights={lights.pressModeSel}
            lifecycle={commands.lifecycle(['press.modeSel'])}
            onToggle={(auto) => {
              commands.send({ type: 'press.modeSel', auto });
            }}
          />
        </PushbuttonGroup>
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
        <PushbuttonGroup title={['DITCHING']}>
          <PushbuttonControl
            label="DITCHING"
            accessibleLabel="Ditching"
            spec={DITCHING_PB}
            hideLabel
            framed
            on={pressure.ditching}
            lights={lights.ditching}
            lifecycle={commands.lifecycle(['press.ditching'])}
            onToggle={(on) => {
              commands.send({ type: 'press.ditching', on });
            }}
          />
        </PushbuttonGroup>
      </div>
      {pressure.modeSelAuto ? (
        <p className={control.notice}>MAN V/S CTL works with MODE SEL on MAN.</p>
      ) : null}
    </ControlPanel>
  );
}
