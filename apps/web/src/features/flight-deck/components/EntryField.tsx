import { Field, Input, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  form: { display: 'flex', gap: touchTarget.gap, alignItems: 'flex-start' },
  // Lines SET up with the input, not the label above it (Field label line + its row gap); a
  // validation message below the input then doesn't move the button.
  submit: { marginTop: `calc(${tokens.lineHeightBase300} + ${tokens.spacingVerticalXXS})` },
  /**
   * The label: one line of base-300 height, no Field padding, so the input starts exactly where
   * SET's offset (and a StepControl caption's keys) put it.
   */
  // Longhands: Fluent sets paddingTop/paddingBottom, which a `paddingBlock` doesn't override.
  label: { lineHeight: tokens.lineHeightBase300, paddingTop: 0, paddingBottom: 0 },
  /** The input gives way (down to its own minimum) before the form overflows a narrow card. */
  field: { minWidth: 0 },
  input: {
    minWidth: 0,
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
  /** Opened by a tap (the QNH window): take the focus when it appears, so the pilot can type. */
  readonly focusOnOpen?: boolean;
  /** Called after a successful SET. */
  readonly onDone?: () => void;
  /** Called on Escape, or when focus leaves the field; set to close an on-demand entry. */
  readonly onCancel?: () => void;
}

/** A typed value (frequency, squawk) with an explicit SET, like the RMP/ATC panel keys. */
export function EntryField(props: EntryFieldProps) {
  const { label, placeholder, onSubmit, inputMode, caption = false, disabled = false } = props;
  const styles = useStyles();
  const control = useControlStyles();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const focusOnOpen = props.focusOnOpen ?? false;
  useEffect(() => {
    if (focusOnOpen) input.current?.focus();
  }, [focusOnOpen]);
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (disabled) return;
    const result = onSubmit(draft);
    if (result.ok) {
      setDraft('');
      setError(null);
      props.onDone?.();
    } else setError(result.message);
  };
  return (
    <form
      className={styles.form}
      onSubmit={submit}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) props.onCancel?.();
      }}
    >
      <Field
        className={styles.field}
        label={{
          children: label,
          className: caption ? mergeClasses(control.caption, styles.label) : styles.label,
        }}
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
          input={{ ref: input }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') props.onCancel?.();
          }}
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
