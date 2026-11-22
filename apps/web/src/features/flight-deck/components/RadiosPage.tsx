import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { RadioId } from '@remote-cockpit/domain';
import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { RADIOS, formatFrequency, parseFrequency, parseSquawk } from '../models/radio';
import { CommandStatus } from './CommandStatus';
import { ControlsUnavailable } from './ControlsUnavailable';
import { EntryField } from './EntryField';
import { GuardDialog } from './GuardDialog';
import { useControlStyles } from './control-styles';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  frequencies: {
    // Sizes the frequencies to the card: two 7-digit values and the swap key must fit a 300px card.
    containerType: 'inline-size',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
    alignItems: 'end',
    gap: tokens.spacingHorizontalS,
  },
  value: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  standby: { alignItems: 'flex-end', textAlign: 'end' },
  frequency: {
    // ~7.5% of the row per glyph keeps "121.950" + swap key inside the card; capped at Hero 700.
    fontSize: `clamp(${tokens.fontSizeBase400}, 7.5cqi, ${tokens.fontSizeHero700})`,
    lineHeight: tokens.lineHeightHero700,
    whiteSpace: 'nowrap',
  },
});

/** Flight Deck › Radio (FR-FD-07): COM and NAV active/standby with transfer, and the squawk. */
export function RadiosPage() {
  const styles = useStyles();
  const control = useControlStyles();
  const systems = useSystems().data;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { radios } = systems;

  const radioPanel = (radio: RadioId, label: string) => {
    const { active, standby } = radios[radio];
    const titleId = `radio-${radio}-title`;
    return (
      <section key={radio} className={control.panel} aria-labelledby={titleId}>
        <IconHeading
          icon={radio.startsWith('com') ? 'radio' : 'adirs'}
          id={titleId}
          className={control.panelTitle}
        >
          {label}
        </IconHeading>
        <div className={styles.frequencies}>
          <div className={styles.value}>
            <span className={control.caption}>ACTIVE</span>
            <output
              className={mergeClasses(control.readout, styles.frequency)}
              aria-label={`${label} active ${formatFrequency(radio, active)}`}
            >
              {formatFrequency(radio, active)}
            </output>
          </div>
          <button
            type="button"
            className={control.button}
            aria-label={`Transfer ${label}: swap active and standby`}
            onClick={() => {
              commands.send({ type: 'radio.swap', radio });
            }}
          >
            ⇄
          </button>
          <div className={mergeClasses(styles.value, styles.standby)}>
            <span className={control.caption}>STBY</span>
            <output
              className={mergeClasses(control.readout, styles.frequency)}
              aria-label={`${label} standby ${formatFrequency(radio, standby)}`}
            >
              {formatFrequency(radio, standby)}
            </output>
          </div>
        </div>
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
        <CommandStatus
          lifecycle={commands.lifecycle([`radio.${radio}.standby`, `radio.${radio}.swap`])}
          control={label}
        />
      </section>
    );
  };

  return (
    <div className={control.panels}>
      {RADIOS.map(({ id, label }) => radioPanel(id, label))}
      <section className={control.panel} aria-labelledby="xpdr-title">
        <IconHeading icon="transponder" id="xpdr-title" className={control.panelTitle}>
          ATC · XPDR
        </IconHeading>
        <output className={control.readout} aria-label={`Squawk ${radios.transponderCode}`}>
          {radios.transponderCode}
        </output>
        <EntryField
          label="SQUAWK"
          placeholder="2000"
          inputMode="numeric"
          onSubmit={(text) => {
            const parsed = parseSquawk(text);
            if (!parsed.ok) return parsed;
            commands.send({ type: 'transponder.setCode', code: parsed.code });
            return { ok: true };
          }}
        />
        <CommandStatus lifecycle={commands.lifecycle(['transponder.code'])} control="Transponder" />
      </section>
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
