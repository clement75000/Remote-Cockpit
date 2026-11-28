import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { RadioId } from '@remote-cockpit/domain';
import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { RADIOS, formatFrequency, parseFrequency } from '../models/radio';
import { AtcPanel } from './AtcPanel';
import { CommandStatus } from './CommandStatus';
import { ControlsUnavailable } from './ControlsUnavailable';
import { EntryField } from './EntryField';
import { GuardDialog } from './GuardDialog';
import { SegmentDisplay } from './SegmentDisplay';
import { TransferKey } from './TransferKey';
import { useControlStyles } from './control-styles';
import { CameraShortcut } from './CameraShortcut';
import { CardCameraContext } from './card-camera-context';
import { DeckCard } from './DeckCard';
import { PanelMaterial } from '../../../shared/components/Card';
import { useCardCameraFollow } from '../hooks/use-camera';

const useStyles = makeStyles({
  frequencies: {
    // Sizes the frequencies to the card: two 7-digit values and the swap key must fit a 300px card.
    containerType: 'inline-size',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
    // Legends on the first row, windows and transfer key on the second: one shared row height.
    gridTemplateRows: 'auto auto',
    columnGap: tokens.spacingHorizontalS,
    rowGap: tokens.spacingVerticalXXS,
  },
  value: {
    display: 'grid',
    gridRow: '1 / span 2',
    gridTemplateRows: 'subgrid',
    rowGap: tokens.spacingVerticalXXS,
    // Fills its column, so both windows are the same width whatever the value ("0.00" or
    // "121.805"); the legend is centred above its window.
    justifyItems: 'center',
    textAlign: 'center',
    maxWidth: '100%',
    minWidth: 0,
  },
  /** The window fills its row, so it and the transfer key are exactly the same height. */
  window: { display: 'flex', alignSelf: 'stretch', justifySelf: 'stretch', minWidth: 0 },
  transfer: { gridColumn: 2, gridRow: 2, alignSelf: 'stretch' },
  /** The white lettering printed above each RMP window. */
  legend: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground2,
  },
  frequency: {
    width: '100%',
    // Digit height ~9% of the row keeps two windows + transfer key inside a 300px card.
    fontSize: `clamp(${tokens.fontSizeBase400}, 9cqi, ${tokens.fontSizeHero800})`,
  },
  camera: { display: 'flex', justifyContent: 'flex-end', gridColumn: '1 / -1' },
  /** The grid's own width decides its columns (a container query, not the screen width). */
  container: { containerType: 'inline-size' },
  /**
   * Explicit columns (not auto-fit), so the ATC · TCAS card can take exactly half the page and
   * still line up with the radio cards above it. As before: the four radios on one row once
   * four 300px cards fit (4 × 300 + 3 gaps = 1248px), else two columns, one on a phone.
   */
  grid: {
    '@container (616px <= width < 1248px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
    '@container (min-width: 1248px)': { gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' },
  },
});

/** Where the Radio page's camera views are saved: one set for the whole pedestal page. */
const RADIO_CARD = 'radio-page';

/**
 * Flight Deck › Radio (FR-FD-07): COM and NAV active/standby with transfer, the ATC panel and TCAS.
 * One camera shortcut serves the whole page; the cards carry none.
 */
export function RadiosPage() {
  const styles = useStyles();
  const control = useControlStyles();
  const follow = useCardCameraFollow(RADIO_CARD);
  const systems = useSystems().data;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { radios } = systems;

  const radioPanel = (radio: RadioId, label: string) => {
    const { active, standby } = radios[radio];
    const titleId = `radio-${radio}-title`;
    return (
      <DeckCard
        key={radio}
        icon={radio.startsWith('com') ? 'radio' : 'adirs'}
        id={titleId}
        title={label}
        camera={false}
      >
        <div className={styles.frequencies}>
          <div className={styles.value}>
            <span className={styles.legend} aria-hidden="true">
              ACTIVE
            </span>
            <output
              className={styles.window}
              aria-label={`${label} active ${formatFrequency(radio, active)}`}
            >
              <SegmentDisplay className={styles.frequency} text={formatFrequency(radio, active)} />
            </output>
          </div>
          <TransferKey
            className={styles.transfer}
            name={`Transfer ${label}: swap active and standby`}
            onPress={() => {
              commands.send({ type: 'radio.swap', radio });
            }}
          />
          <div className={styles.value}>
            <span className={styles.legend} aria-hidden="true">
              STBY/CRS
            </span>
            <output
              className={styles.window}
              aria-label={`${label} standby ${formatFrequency(radio, standby)}`}
            >
              <SegmentDisplay className={styles.frequency} text={formatFrequency(radio, standby)} />
            </output>
          </div>
        </div>
        <CommandStatus
          lifecycle={commands.lifecycle([`radio.${radio}.standby`, `radio.${radio}.swap`])}
          control={label}
        >
          <EntryField
            label={`${label} STBY`}
            placeholder={radio.startsWith('com') ? '121.805' : '110.30'}
            inputMode="decimal"
            onSubmit={(text) => {
              const parsed = parseFrequency(radio, text);
              if (!parsed.ok) return parsed;
              commands.send({ type: 'radio.setStandby', radio, frequency: parsed.frequency });
              return { ok: true };
            }}
          />
        </CommandStatus>
      </DeckCard>
    );
  };

  return (
    // The pedestal's RMPs and ATC/TCAS panel: the overhead's paint, lettering lit by the main
    // panel and pedestal integral lighting.
    <PanelMaterial texture="a320" integral={systems.panelLights.integMainPanel}>
      <div className={styles.container}>
        <div className={mergeClasses(control.panels, styles.grid)} onClickCapture={follow}>
          {/* On the page, above the cards: in the page's colours, not the panel's. */}
          <div className={styles.camera}>
            <CameraShortcut card={RADIO_CARD} title="Radio" />
          </div>
          {RADIOS.map(({ id, label }) => radioPanel(id, label))}
          <CardCameraContext.Provider value={false}>
            <AtcPanel radios={radios} commands={commands} />
          </CardCameraContext.Provider>
          <GuardDialog
            request={commands.guardRequest}
            onConfirm={commands.confirmGuard}
            onCancel={commands.cancelGuard}
          />
        </div>
      </div>
    </PanelMaterial>
  );
}
