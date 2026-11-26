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
import { useControlStyles } from './control-styles';
import { CameraShortcut } from './CameraShortcut';
import { CardCameraContext } from './card-camera-context';
import { CardHeading } from './CardHeading';
import { useCardCameraFollow } from '../hooks/use-camera';

const useStyles = makeStyles({
  frequencies: {
    // Sizes the frequencies to the card: two 7-digit values and the swap key must fit a 300px card.
    containerType: 'inline-size',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
    alignItems: 'end',
    gap: tokens.spacingHorizontalS,
  },
  value: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: 0 },
  standby: { alignItems: 'flex-end', textAlign: 'end' },
  /** The white lettering printed above each RMP window. */
  legend: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground2,
  },
  frequency: {
    // Digit height ~9% of the row keeps two windows + transfer key inside a 300px card.
    fontSize: `clamp(${tokens.fontSizeBase400}, 9cqi, ${tokens.fontSizeHero800})`,
  },
  transfer: {
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeHero700,
    lineHeight: 1,
    paddingInline: tokens.spacingHorizontalS,
  },
  camera: { display: 'flex', justifyContent: 'flex-end', gridColumn: '1 / -1' },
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
      <section key={radio} className={control.panel} aria-labelledby={titleId}>
        <CardHeading
          icon={radio.startsWith('com') ? 'radio' : 'adirs'}
          id={titleId}
          title={label}
          camera={false}
        >
          {label}
        </CardHeading>
        <div className={styles.frequencies}>
          <div className={styles.value}>
            <span className={styles.legend} aria-hidden="true">
              ACTIVE
            </span>
            <output aria-label={`${label} active ${formatFrequency(radio, active)}`}>
              <SegmentDisplay className={styles.frequency} text={formatFrequency(radio, active)} />
            </output>
          </div>
          <button
            type="button"
            className={mergeClasses(control.button, styles.transfer)}
            aria-label={`Transfer ${label}: swap active and standby`}
            onClick={() => {
              commands.send({ type: 'radio.swap', radio });
            }}
          >
            ↔
          </button>
          <div className={mergeClasses(styles.value, styles.standby)}>
            <span className={styles.legend} aria-hidden="true">
              STBY/CRS
            </span>
            <output aria-label={`${label} standby ${formatFrequency(radio, standby)}`}>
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
      </section>
    );
  };

  return (
    <div className={control.panels} onClickCapture={follow}>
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
  );
}
