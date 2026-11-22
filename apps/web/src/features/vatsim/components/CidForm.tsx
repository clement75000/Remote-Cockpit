import { Button, Field, Input, makeStyles, tokens } from '@fluentui/react-components';
import { useState } from 'react';
import { touchTarget } from '@remote-cockpit/ui';
import { vatsimCidSchema } from '@remote-cockpit/shared';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  form: {
    display: 'flex',
    gap: tokens.spacingHorizontalS,
    alignItems: 'flex-end',
    flexWrap: 'wrap',
  },
  input: { width: '11em', minHeight: touchTarget.standard },
  button: { minHeight: touchTarget.standard },
});

/** Entry of the pilot's VATSIM CID, kept on this device. */
export function CidForm({
  onDone,
  submitLabel = 'Track',
}: {
  readonly onDone?: () => void;
  readonly submitLabel?: string;
}) {
  const styles = useStyles();
  const stored = usePreferencesStore((state) => state.vatsimCid);
  const setCid = usePreferencesStore((state) => state.setVatsimCid);
  const [value, setValue] = useState(stored);
  const valid = vatsimCidSchema.safeParse(value).success && value !== '';

  const submit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (!valid) return;
    setCid(value);
    onDone?.();
  };

  return (
    <form className={styles.form} onSubmit={submit}>
      <Field
        label="VATSIM CID"
        hint="Your VATSIM member number. Only public network data is read; nothing is sent to VATSIM."
        validationMessage={value !== '' && !valid ? 'A CID is a number of up to 8 digits.' : null}
      >
        <Input
          className={styles.input}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(_, data) => {
            setValue(data.value.replace(/\D/g, '').slice(0, 8));
          }}
        />
      </Field>
      <Button className={styles.button} appearance="primary" type="submit" disabled={!valid}>
        {submitLabel}
      </Button>
      {stored !== '' ? (
        <Button
          className={styles.button}
          onClick={() => {
            setCid('');
            setValue('');
            onDone?.();
          }}
        >
          Forget CID
        </Button>
      ) : null}
    </form>
  );
}
