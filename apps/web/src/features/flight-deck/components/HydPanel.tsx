import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ControlPanel } from './ControlPanel';
import { OverheadButton } from './OverheadButton';

const useStyles = makeStyles({
  /** Green, blue, then yellow system, left to right as on the overhead (PTU above yellow). */
  row: {
    width: '100%',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalM,
  },
});

export interface HydPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/** Overhead HYD panel: engine pumps, electric pumps and the PTU. */
export function HydPanel({ overhead, commands }: HydPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="HYD" id="hyd-title">
      <div className={styles.row}>
        <OverheadButton id="hydEng1Pump" overhead={overhead} commands={commands} />
        <OverheadButton id="hydBlueElecPump" overhead={overhead} commands={commands} />
        <OverheadButton id="hydPtu" overhead={overhead} commands={commands} />
        <OverheadButton id="hydEng2Pump" overhead={overhead} commands={commands} />
        <OverheadButton id="hydYellowElecPump" overhead={overhead} commands={commands} />
      </div>
    </ControlPanel>
  );
}
