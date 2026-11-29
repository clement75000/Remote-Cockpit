import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import { touchTarget } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { parseSquawk } from '../models/radio';
import { AtcKnobs, TcasKnobs } from './AtcKnobs';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { EntryField } from './EntryField';
import { RoundKey } from './RoundKey';
import { SegmentDisplay } from './SegmentDisplay';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  /**
   * The pedestal ATC/TCAS panel without its keypad: the ATC knob column on the left; the code
   * window (with the squawk entry in place of the keys), IDENT and the TCAS knobs on the right.
   * On a phone the right half wraps under the knob column.
   */
  panel: {
    flexBasis: '100%',
    display: 'flex',
    flexWrap: 'wrap',
    // Centred in the card both ways: the spare width split equally, and the shorter of the
    // knob column and the right half centred against the taller.
    alignItems: 'center',
    justifyContent: 'center',
    // L, not wider: the knob column and the one-line TCAS row just fit a tablet's half-width card.
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalL,
  },
  right: {
    // Shrinks (its CODE/SQUAWK row wrapping) before it wraps under the knob column.
    flex: '1 1 16rem',
    // …but no wider than its content, so the pair can be centred.
    maxWidth: 'max-content',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    minWidth: 0,
  },
  /** CODE and SQUAWK on one line: the same legend line, so both boxes start and end level. */
  codeRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: tokens.spacingHorizontalM,
  },
  column: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  legend: { lineHeight: tokens.lineHeightBase300 },
  /** The squawk window as tall as the SQUAWK input beside it. */
  window: { display: 'flex' },
  code: { height: touchTarget.flightControl },
  ident: { alignSelf: 'flex-start' },
  /**
   * Half the Radio page's grid (RadiosPage: two columns, four when the radios fit on one row), so its edges
   * line up with the radio cards above; the whole row on a phone.
   */
  card: {
    '@container (616px <= width < 1248px)': { gridColumn: 'span 1' },
    '@container (min-width: 1248px)': { gridColumn: 'span 2' },
  },
});

export interface AtcPanelProps {
  readonly radios: NonNullable<SystemsDto>['radios'];
  readonly commands: FlightDeckCommands;
}

/** Pedestal ATC/TCAS panel laid out as in the aircraft: rotary knobs, code window and IDENT. */
export function AtcPanel({ radios, commands }: AtcPanelProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const legend = mergeClasses(control.caption, styles.legend);
  return (
    <ControlPanel
      title="ATC · TCAS"
      id="xpdr-title"
      icon="transponder"
      wide
      className={styles.card}
    >
      <div className={styles.panel}>
        <AtcKnobs radios={radios} commands={commands} />
        <div className={styles.right}>
          <div className={styles.codeRow}>
            <div className={styles.column}>
              <span className={legend} aria-hidden="true">
                CODE
              </span>
              <CommandStatus
                lifecycle={commands.lifecycle(['transponder.code'])}
                control="Transponder"
              >
                <output className={styles.window} aria-label={`Squawk ${radios.transponderCode}`}>
                  <SegmentDisplay
                    className={mergeClasses(control.segmentWindow, styles.code)}
                    text={radios.transponderCode}
                  />
                </output>
              </CommandStatus>
            </div>
            <EntryField
              label="SQUAWK"
              caption
              placeholder="2000"
              inputMode="numeric"
              onSubmit={(text) => {
                const parsed = parseSquawk(text);
                if (!parsed.ok) return parsed;
                commands.send({ type: 'transponder.setCode', code: parsed.code });
                return { ok: true };
              }}
            />
          </div>
          <div className={styles.ident}>
            <CommandStatus lifecycle={commands.lifecycle(['transponder.ident'])} control="IDENT">
              <RoundKey
                legend="IDENT"
                name="IDENT"
                held={radios.atc.ident}
                onPress={() => {
                  commands.send({ type: 'transponder.ident' });
                }}
              />
            </CommandStatus>
          </div>
          <TcasKnobs radios={radios} commands={commands} />
        </div>
      </div>
    </ControlPanel>
  );
}
