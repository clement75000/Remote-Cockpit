import { makeStyles, tokens } from '@fluentui/react-components';
import type { AdirsId } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { ReactNode } from 'react';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ControlPanel } from './ControlPanel';
import { OverheadButton } from './OverheadButton';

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
  /** ADIRS printed over its ON BAT light, as on the panel. */
  onBat: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  printed: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
  /** The ON BAT light: a flat lens, wider than a key, lit amber from within. */
  lens: {
    display: 'grid',
    placeItems: 'center',
    width: `calc(${touchTarget.flightControl} * 1.6)`,
    height: `calc(${touchTarget.flightControl} * 0.6)`,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusSmall,
    backgroundColor: tokens.colorNeutralBackground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground3,
  },
  unlit: { opacity: 0.3 },
  lit: { color: aviationVars.avCaution, textShadow: '0 0 6px currentColor' },
  column: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalS,
  },
});

/** ADIRS printed over the ON BAT light (read from the aircraft; it has no switch). */
function OnBatLight({ lit }: { readonly lit: boolean }) {
  const styles = useStyles();
  return (
    <div
      className={styles.onBat}
      role="status"
      aria-label={`ADIRS on battery: ${lit ? 'on' : 'off'}`}
    >
      <span className={styles.printed} aria-hidden="true">
        ADIRS
      </span>
      <span className={styles.lens} aria-hidden="true">
        <span className={lit ? styles.lit : styles.unlit}>ON BAT</span>
      </span>
    </div>
  );
}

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
  /** On the header's right: the OVHD page's camera shortcut, which this card carries. */
  readonly actions?: ReactNode;
}

/** Overhead ADIRS panel: ON BAT light, then IR pushbutton, mode knob and ADR pushbutton per unit. */
export function AdirsPanel({ overhead, commands, knob, actions }: AdirsPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="ADIRS" id="adirs-title" actions={actions}>
      <div className={styles.layout}>
        <OnBatLight lit={overhead.lights.pushbuttons.adirsOnBat.upper} />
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
