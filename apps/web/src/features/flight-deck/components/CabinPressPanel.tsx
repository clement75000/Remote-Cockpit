import { makeStyles, tokens } from '@fluentui/react-components';
import { feet } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  LDG_ELEV_OPTIONS,
  MAN_VS_OPTIONS,
  formatLandingElevation,
  ldgElevDetent,
} from '../models/atc';
import { DITCHING_PB, MODE_SEL_PB } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import { RotaryControl } from './RotaryControl';
import { ToggleSwitchControl } from './ToggleSwitch';
import { useControlStyles } from './control-styles';

export interface CabinPressPanelProps {
  readonly pressure: NonNullable<SystemsDto>['overhead']['cabinPressure'];
  /** MODE SEL and DITCHING lenses, as lit in the aircraft. */
  readonly lights: NonNullable<SystemsDto>['overhead']['lights'];
  readonly commands: FlightDeckCommands;
}

const useStyles = makeStyles({
  knob: { display: 'flex', flexDirection: 'column', alignItems: 'center' },
  header: {
    // Two pushbutton-title lines' room, text at the bottom: LDG ELEV shares the title line of
    // MAN V/S CTL, MODE SEL and DITCHING.
    display: 'flex',
    alignItems: 'flex-end',
    gap: '0.4em',
    minHeight: `calc(${tokens.lineHeightBase200} * 2)`,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground2,
  },
  readout: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground1,
  },
  line: {
    width: '100%',
    display: 'flex',
    flexWrap: 'wrap',
    // Top-aligned: MAN V/S CTL, MODE SEL, LDG ELEV and DITCHING titles share one line.
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalL,
  },
});

/** Overhead CABIN PRESS panel: automatic settings, manual control, and ditching. */
export function CabinPressPanel({ pressure, lights, commands }: CabinPressPanelProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const elevation = pressure.landingElevation;
  return (
    <ControlPanel title="CABIN PRESS" id="cabin-press-title">
      {/* One line, left to right as on the overhead: MAN V/S CTL, MODE SEL, LDG ELEV, DITCHING. */}
      <div className={styles.line}>
        <ToggleSwitchControl
          twoLineTitle
          handle="bat"
          label="MAN V/S CTL"
          accessibleLabel="Manual vertical speed control"
          options={MAN_VS_OPTIONS}
          value={pressure.manVs ?? 'neutral'}
          disabled={pressure.modeSelAuto}
          lifecycle={commands.lifecycle(['press.manVs'])}
          onSelect={(position) => {
            // Spring-loaded: UP or DN is held a moment, then the lever returns to neutral.
            if (position !== 'neutral') commands.send({ type: 'press.manVs', direction: position });
          }}
        />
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
        <div className={styles.knob}>
          {/* The setting is printed beside the name, so nothing sits under the dial's legends. */}
          <span className={styles.header} aria-hidden="true">
            LDG ELEV <span className={styles.readout}>{formatLandingElevation(elevation)}</span>
          </span>
          <RotaryControl
            label="LDG ELEV"
            accessibleLabel={`Landing elevation, ${formatLandingElevation(elevation)}`}
            options={LDG_ELEV_OPTIONS}
            value={ldgElevDetent(elevation)}
            sweep={270}
            knob="skirt"
            hideLabel
            lifecycle={commands.lifecycle(['press.landingElevation'])}
            onSelect={(value) => {
              commands.send({
                type: 'press.landingElevation',
                elevation: value === 'auto' ? null : feet(Number(value)),
              });
            }}
          />
        </div>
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
