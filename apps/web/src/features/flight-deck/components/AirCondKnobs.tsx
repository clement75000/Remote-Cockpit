import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  AIR_COND_ZONES,
  PACK_FLOW_OPTIONS,
  X_BLEED_OPTIONS,
  formatZoneTemp,
  zoneTempAfter,
} from '../models/aircond';
import { CommandStatus } from './CommandStatus';
import { PushbuttonGroup } from './PushbuttonGroup';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

type AirCond = NonNullable<SystemsDto>['overhead']['airCond'];

const useStyles = makeStyles({
  /** COCKPIT | FWD CABIN | AFT CABIN side by side, as on the panel. */
  zones: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: tokens.spacingHorizontalL,
  },
  /** Colder, the selected temperature, hotter: the zone name is printed above, as over the knob. */
  zone: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
  temp: {
    minWidth: '4.5em',
    textAlign: 'center',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums',
    color: tokens.colorNeutralForeground1,
  },
});

export interface AirCondKnobProps {
  readonly airCond: AirCond;
  readonly commands: FlightDeckCommands;
}

/** PACK FLOW selector: LO / NORM / HI. */
export function PackFlowKnob({ airCond, commands }: AirCondKnobProps) {
  return (
    <SwitchControl
      label="PACK FLOW"
      accessibleLabel="Pack flow"
      options={PACK_FLOW_OPTIONS}
      value={airCond.packFlow}
      lifecycle={commands.lifecycle(['aircond.packFlow'])}
      onSelect={(flow) => {
        commands.send({ type: 'aircond.packFlow', flow });
      }}
    />
  );
}

/** X BLEED selector: SHUT / AUTO / OPEN. */
export function XBleedKnob({ airCond, commands }: AirCondKnobProps) {
  return (
    <SwitchControl
      label="X BLEED"
      accessibleLabel="Crossbleed"
      options={X_BLEED_OPTIONS}
      value={airCond.xBleed}
      lifecycle={commands.lifecycle(['aircond.xBleed'])}
      onSelect={(position) => {
        commands.send({ type: 'aircond.xBleed', position });
      }}
    />
  );
}

/** COCKPIT, FWD CABIN and AFT CABIN temperature selectors, COLD (−) to HOT (+). */
export function ZoneTempKnobs({ airCond, commands }: AirCondKnobProps) {
  const styles = useStyles();
  const control = useControlStyles();
  return (
    <div className={styles.zones}>
      {AIR_COND_ZONES.map(({ id, label, name }) => {
        const current = airCond.zoneTemps[id];
        const turn = (direction: 1 | -1) => {
          const temperature = zoneTempAfter(current, direction);
          return temperature === null
            ? null
            : () => {
                commands.send({ type: 'aircond.zoneTemp', zone: id, temperature });
              };
        };
        return (
          <PushbuttonGroup key={id} title={[label]}>
            <CommandStatus lifecycle={commands.lifecycle([`aircond.${id}`])} control={name}>
              <div role="group" aria-label={name} className={styles.zone}>
                <button
                  type="button"
                  className={control.button}
                  aria-label={`${name}: colder`}
                  disabled={turn(-1) === null}
                  onClick={turn(-1) ?? undefined}
                >
                  −
                </button>
                <output className={styles.temp} aria-label={`${name} ${formatZoneTemp(current)}`}>
                  {formatZoneTemp(current)}
                </output>
                <button
                  type="button"
                  className={control.button}
                  aria-label={`${name}: hotter`}
                  disabled={turn(1) === null}
                  onClick={turn(1) ?? undefined}
                >
                  +
                </button>
              </div>
            </CommandStatus>
          </PushbuttonGroup>
        );
      })}
    </div>
  );
}
