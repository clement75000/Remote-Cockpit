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
import { StepControl } from './StepControl';
import { SwitchControl } from './SwitchControl';

type AirCond = NonNullable<SystemsDto>['overhead']['airCond'];

const useStyles = makeStyles({
  /** COCKPIT | FWD CABIN | AFT CABIN side by side, as on the panel. */
  zones: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: tokens.spacingHorizontalL,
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

/** COCKPIT, FWD CABIN and AFT CABIN temperature selectors, COLD to HOT. */
export function ZoneTempKnobs({ airCond, commands }: AirCondKnobProps) {
  const styles = useStyles();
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
          <CommandStatus key={id} lifecycle={commands.lifecycle([`aircond.${id}`])} control={name}>
            <StepControl
              label={label}
              name={name}
              value={formatZoneTemp(current)}
              decreaseLabel="COLD"
              increaseLabel="HOT"
              onDecrease={turn(-1)}
              onIncrease={turn(1)}
            />
          </CommandStatus>
        );
      })}
    </div>
  );
}
