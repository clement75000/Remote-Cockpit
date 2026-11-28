import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ECAM_PAGE_KEYS, type EcamButton } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { AnnunciatorButton, touchTarget } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { ECAM_DISPLAYS, ECAM_KEYS, ECAM_KEY_LAYOUT } from '../models/efis';
import { BrightnessKnob } from './BrightnessKnob';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';

/** Wide enough for the six key columns beside the display knobs. */
const PANEL_LAYOUT = '@container (min-width: 33.5rem)';
/** Wide enough for the six key columns, the display knobs above them. */
const KEY_LAYOUT = '@container (min-width: 27rem)';

const useStyles = makeStyles({
  body: { flexBasis: '100%', containerType: 'inline-size', minWidth: 0 },
  /** UPPER / LOWER DISPLAY knobs on the left, the keys on the right; knobs above when narrow. */
  layout: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: tokens.spacingHorizontalL,
    [PANEL_LAYOUT]: { flexWrap: 'nowrap', columnGap: tokens.spacingHorizontalS },
  },
  knobs: {
    display: 'flex',
    justifyContent: 'center',
    gap: tokens.spacingHorizontalL,
    flexBasis: '100%',
    [PANEL_LAYOUT]: { flexDirection: 'column', flexBasis: 'auto' },
  },
  /** Narrow: three keys a row, in panel order. Wide: each key at its place on the panel. */
  keys: {
    flexGrow: 1,
    minWidth: 0,
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: touchTarget.gap,
    alignContent: 'start',
    // Each cell stretches its key to the column width.
    '& > div': { display: 'grid', minWidth: 0 },
    [KEY_LAYOUT]: { gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' },
  },
  /** T.O CONFIG and EMER CANC sit a little apart from the page keys, as on the panel. */
  topRow: { [KEY_LAYOUT]: { marginBottom: tokens.spacingVerticalS } },
  r1: { [KEY_LAYOUT]: { gridRow: 1 } },
  r2: { [KEY_LAYOUT]: { gridRow: 2 } },
  r3: { [KEY_LAYOUT]: { gridRow: 3 } },
  r4: { [KEY_LAYOUT]: { gridRow: 4 } },
  c1: { [KEY_LAYOUT]: { gridColumn: 1 } },
  c2: { [KEY_LAYOUT]: { gridColumn: 2 } },
  c3: { [KEY_LAYOUT]: { gridColumn: 3 } },
  c4: { [KEY_LAYOUT]: { gridColumn: 4 } },
  c5: { [KEY_LAYOUT]: { gridColumn: 5 } },
  c6: { [KEY_LAYOUT]: { gridColumn: 6 } },
});

/** The keys with a light: the SD page keys, STS and CLR. */
const ECAM_LIT_KEYS: ReadonlySet<EcamButton> = new Set([...ECAM_PAGE_KEYS, 'clr']);

interface EcamPanelProps {
  readonly displays: NonNullable<SystemsDto>['displays'];
  /** Which keys the aircraft lights (the SD page shown, STS, CLR). */
  readonly lights: NonNullable<SystemsDto>['ecamLights'];
  readonly commands: FlightDeckCommands;
}

/**
 * ECAM control panel as on the pedestal: UPPER and LOWER DISPLAY brightness knobs on the left;
 * T.O CONFIG, EMER CANC, the SD page keys, CLR (both ends), STS and RCL on the right.
 */
export function EcamPanel({ displays, lights, commands }: EcamPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="ECAM" id="ecam-title">
      <div className={styles.body}>
        <div className={styles.layout}>
          <div className={styles.knobs}>
            {ECAM_DISPLAYS.map(({ id, title, subtitle, name }) => (
              <BrightnessKnob
                key={id}
                title={title}
                subtitle={subtitle}
                name={name}
                value={displays[id]}
                lifecycle={commands.lifecycle([`display.${id}`])}
                onSelect={(brightness) => {
                  commands.send({ type: 'display.brightness', display: id, brightness });
                }}
              />
            ))}
          </div>
          <div className={styles.keys}>
            {ECAM_KEY_LAYOUT.map(({ key: { id, label, name }, row, column }) => {
              const shown = annunciator(lights[id], commands.lifecycle([`ecam.${id}`]));
              return (
                <div
                  key={`${id}-${String(column)}`}
                  className={mergeClasses(
                    styles[`r${row}`],
                    styles[`c${column}`],
                    row === 1 && styles.topRow,
                  )}
                >
                  <AnnunciatorButton
                    label={label}
                    accessibleName={name}
                    state={shown.state}
                    lit={shown.lit}
                    // Only the keys the aircraft lights carry the three lines (not ALL, RCL…).
                    indicator={ECAM_LIT_KEYS.has(id) ? 'lines' : 'none'}
                    face={id === 'emerCanc' ? 'red' : undefined}
                    litDescription="lit"
                    onPress={() => {
                      commands.send({ type: 'ecam.press', button: id });
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <CommandStatus
        lifecycle={commands.lifecycle(ECAM_KEYS.map(({ id }) => `ecam.${id}`))}
        control="ECAM key"
      />
    </ControlPanel>
  );
}
