import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import { aviationVars } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ANTI_ICE } from '../models/overhead';
import { ANTI_ICE_PB, PROBE_HEAT_PB } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';

const useStyles = makeStyles({
  /** WING, ENG 1, ENG 2, then PROBE/WINDOW HEAT, left to right as on the overhead. */
  row: {
    width: '100%',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalM,
    // Four equal columns, so the wide PROBE/WINDOW HEAT title doesn't stretch the last gap.
    '@container (min-width: 22rem)': {
      position: 'relative',
      display: 'grid',
      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
      justifyItems: 'center',
      alignItems: 'start',
      // The white lines printed either side of the engines (WING | ENG 1 ENG 2 | PROBE/WINDOW
      // HEAT); the columns are equal and abut, so they sit a quarter in from each side.
      '::before': {
        content: '""',
        position: 'absolute',
        top: tokens.spacingVerticalXS,
        bottom: tokens.spacingVerticalXS,
        left: `calc(25% - ${tokens.strokeWidthThick} / 2)`,
        width: tokens.strokeWidthThick,
        backgroundColor: aviationVars.avPanelLegend,
      },
      '::after': {
        content: '""',
        position: 'absolute',
        top: tokens.spacingVerticalXS,
        bottom: tokens.spacingVerticalXS,
        left: `calc(75% - ${tokens.strokeWidthThick} / 2)`,
        width: tokens.strokeWidthThick,
        backgroundColor: aviationVars.avPanelLegend,
      },
    },
  },
  /** AUTO, printed upright down the side of PROBE/WINDOW HEAT (its normal position). */
  auto: {
    alignSelf: 'center',
    writingMode: 'vertical-rl',
    textOrientation: 'upright',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase100,
    fontWeight: tokens.fontWeightBold,
    lineHeight: '1',
    letterSpacing: '-0.1em',
    color: aviationVars.avPanelLegend,
  },
});

export interface AntiIcePanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/** Overhead ANTI ICE panel with PROBE/WINDOW HEAT. */
export function AntiIcePanel({ overhead, commands }: AntiIcePanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="ANTI ICE" id="anti-ice-title">
      <div className={styles.row}>
        {ANTI_ICE.map(({ id, label, name }) => (
          <PushbuttonGroup key={id} title={[label]}>
            <PushbuttonControl
              label={label}
              accessibleLabel={name}
              spec={ANTI_ICE_PB}
              hideLabel
              framed
              on={overhead.antiIce[id]}
              lights={overhead.lights.antiIce[id]}
              lifecycle={commands.lifecycle([`antiIce.${id}`])}
              onToggle={(on) => {
                commands.send({ type: 'antiIce.set', system: id, on });
              }}
            />
          </PushbuttonGroup>
        ))}
        <PushbuttonGroup title={['PROBE/WINDOW', 'HEAT']}>
          <PushbuttonControl
            label="PROBE/WINDOW HEAT"
            accessibleLabel="Probe and window heat"
            spec={PROBE_HEAT_PB}
            hideLabel
            framed
            on={overhead.probeWindowHeat}
            lights={overhead.lights.probeWindowHeat}
            lifecycle={commands.lifecycle(['antiIce.probeWindowHeat'])}
            onToggle={(on) => {
              commands.send({ type: 'antiIce.probeWindowHeat', on });
            }}
          />
          <span aria-hidden="true" className={styles.auto}>
            AUTO
          </span>
        </PushbuttonGroup>
      </div>
    </ControlPanel>
  );
}
