import { makeStyles, tokens } from '@fluentui/react-components';
import type { AdirsId } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { ReactNode } from 'react';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ControlPanel } from './ControlPanel';
import { OverheadButton, OverheadIndicator } from './OverheadButton';

const useStyles = makeStyles({
  layout: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalS,
  },
  /**
   * Three columns 1 · 3 · 2 as on the overhead: IR on top, the mode knob, ADR below. On a phone
   * they wrap rather than squeeze the knobs (each compact knob needs about 8rem).
   */
  columns: {
    width: '100%',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 8rem), 1fr))',
    justifyItems: 'center',
    gap: tokens.spacingHorizontalS,
  },
  column: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalS,
  },
});

/** Left to right as on the panel: ADIRS 1, 3, 2. */
const COLUMNS = [
  { id: 'ir1', ir: 'adirsIr1', adr: 'adirsAdr1' },
  { id: 'ir3', ir: 'adirsIr3', adr: 'adirsAdr3' },
  { id: 'ir2', ir: 'adirsIr2', adr: 'adirsAdr2' },
] as const satisfies readonly { id: AdirsId; ir: string; adr: string }[];

export interface AdirsPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
  /** The OFF / NAV / ATT mode knob of one ADIRS, drawn by the page. */
  readonly knob: (id: AdirsId) => ReactNode;
}

/** Overhead ADIRS panel: ON BAT light, then IR pushbutton, mode knob and ADR pushbutton per unit. */
export function AdirsPanel({ overhead, commands, knob }: AdirsPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="ADIRS" id="adirs-title">
      <div className={styles.layout}>
        <OverheadIndicator id="adirsOnBat" overhead={overhead} commands={commands} />
        <div className={styles.columns}>
          {COLUMNS.map(({ id, ir, adr }) => (
            <div key={id} className={styles.column}>
              <OverheadButton id={ir} overhead={overhead} commands={commands} />
              {knob(id)}
              <OverheadButton id={adr} overhead={overhead} commands={commands} />
            </div>
          ))}
        </div>
      </div>
    </ControlPanel>
  );
}
