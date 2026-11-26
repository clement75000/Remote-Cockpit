import { Field, Input, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { useState, type SyntheticEvent } from 'react';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  form: { display: 'flex', gap: touchTarget.gap, alignItems: 'flex-start' },
  // Lines SET up with the input, not the label above it (Field label line + its row gap); a
  // validation message below the input then doesn't move the button.
  submit: { marginTop: `calc(${tokens.lineHeightBase300} + ${tokens.spacingVerticalXXS})` },
  /** The label as a control caption, on the Field label's line height (so SET stays aligned). */
  caption: { lineHeight: tokens.lineHeightBase300 },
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
  /** Label in the control caption style, to match a `StepControl` caption beside it. */
  readonly caption?: boolean;
  /** Locked (e.g. QNH while the baro is on STD): shown, but neither typed in nor sent. */
  readonly disabled?: boolean;
}

/** A typed value (frequency, squawk) with an explicit SET, like the RMP/ATC panel keys. */
export function EntryField(props: EntryFieldProps) {
  const { label, placeholder, onSubmit, inputMode, caption = false, disabled = false } = props;
  const styles = useStyles();
  const control = useControlStyles();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (disabled) return;
    const result = onSubmit(draft);
    if (result.ok) {
      setDraft('');
      setError(null);
    } else setError(result.message);
  };
  return (
    <form className={styles.form} onSubmit={submit}>
      <Field
        label={
          caption
            ? { children: label, className: mergeClasses(control.caption, styles.caption) }
            : label
        }
        validationState={error ? 'error' : 'none'}
        {...(error ? { validationMessage: error } : {})}
      >
        <Input
          className={styles.input}
          value={draft}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete="off"
          disabled={disabled}
          onChange={(_event, data) => {
            setDraft(data.value);
          }}
        />
      </Field>
      <button
        type="submit"
        className={mergeClasses(control.button, styles.submit)}
        aria-label={`Set ${label}`}
        disabled={disabled}
      >
        SET
      </button>
    </form>
  );
}
