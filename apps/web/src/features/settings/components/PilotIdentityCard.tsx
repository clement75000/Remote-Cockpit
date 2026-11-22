import { Body1, Field, Input, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { CidForm } from '../../vatsim';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  card: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  input: { width: '16em', minHeight: touchTarget.standard },
  hint: { color: tokens.colorNeutralForeground3 },
});

/** Settings › Preferences › Pilot identity: SimBrief pilot and VATSIM CID, kept on this device. */
export function PilotIdentityCard() {
  const styles = useStyles();
  const pilot = usePreferencesStore((state) => state.simBriefPilot);
  const setPilot = usePreferencesStore((state) => state.setSimBriefPilot);
  return (
    <div className={styles.card}>
      <Body1 as="p" className={styles.hint}>
        Set once: Flight › F-PLN loads your latest OFP and Online › Pilot follows your connection
        with these.
      </Body1>
      <Field
        label="SimBrief username or pilot ID"
        hint="Used by “Load latest OFP”. Saved as you type."
      >
        <Input
          className={styles.input}
          value={pilot}
          maxLength={64}
          autoComplete="off"
          spellCheck={false}
          onChange={(_, data) => {
            setPilot(data.value.trim());
          }}
        />
      </Field>
      <CidForm submitLabel="Save CID" />
    </div>
  );
}
