import { Field, Input, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { useState, type SyntheticEvent } from 'react';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  form: { display: 'flex', gap: touchTarget.gap, alignItems: 'flex-start' },
  input: {
    minHeight: touchTarget.flightControl,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase500,
    maxWidth: '180px',
  },
});

export type EntryResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

export interface EntryFieldProps {
  readonly label: string;
  readonly placeholder: string;
  /** Validates and sends the entry; a failure message keeps the draft. */
  readonly onSubmit: (text: string) => EntryResult;
  readonly inputMode: 'decimal' | 'numeric';
}

/** A typed value (frequency, squawk) with an explicit SET, like the RMP/ATC panel keys. */
export function EntryField({ label, placeholder, onSubmit, inputMode }: EntryFieldProps) {
  const styles = useStyles();
  const control = useControlStyles();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    const result = onSubmit(draft);
    if (result.ok) {
      setDraft('');
      setError(null);
    } else setError(result.message);
  };
  return (
    <form className={styles.form} onSubmit={submit}>
      <Field
        label={label}
        validationState={error ? 'error' : 'none'}
        {...(error ? { validationMessage: error } : {})}
      >
        <Input
          className={styles.input}
          value={draft}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete="off"
          onChange={(_event, data) => {
            setDraft(data.value);
          }}
        />
      </Field>
      <button type="submit" className={control.button} aria-label={`Set ${label}`}>
        SET
      </button>
    </form>
  );
}
