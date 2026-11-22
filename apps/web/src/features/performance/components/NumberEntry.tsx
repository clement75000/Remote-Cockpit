import { Button, Input, Label, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { useId, useState } from 'react';
import { parseNumber, roundTo, type NumericFieldSpec } from '../models/performance-draft';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  row: {
    display: 'grid',
    gridTemplateColumns: 'auto minmax(64px, 1fr) auto auto',
    alignItems: 'center',
    gap: touchTarget.gap,
  },
  label: { fontWeight: tokens.fontWeightSemibold, letterSpacing: '0.04em' },
  step: { minWidth: touchTarget.standard, minHeight: touchTarget.standard },
  input: {
    minHeight: touchTarget.standard,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
  },
  unit: { color: tokens.colorNeutralForeground3, minWidth: '28px' },
});

export interface NumberEntryProps {
  readonly spec: NumericFieldSpec;
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** Shown, typed and stepped in another unit than the stored one (kg/lb, m/ft). */
  readonly display?: {
    readonly unit: string;
    readonly fromBase: (value: number) => number;
    readonly toBase: (shown: number) => number;
  };
}

/**
 * A numeric entry, typed or stepped with the ± keys. The text is kept while it is not a number
 * yet ("-", "1."), so negative and decimal values can be typed. Presentational.
 */
export function NumberEntry({ spec, value: base, onChange: setBase, display }: NumberEntryProps) {
  const styles = useStyles();
  const value = display ? roundTo(display.fromBase(base), spec.decimals) : base;
  const onChange = (shown: number) => {
    setBase(display ? Math.round(display.toBase(shown)) : shown);
  };
  const id = useId();
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    // A change from outside (± keys, FROM FLIGHT, RESET) replaces the text being typed.
    setShown(value);
    if (parseNumber(text, spec.decimals) !== value) setText(String(value));
  }
  const step = (direction: 1 | -1) => {
    onChange(roundTo(value + direction * spec.step, spec.decimals));
  };
  return (
    <div className={styles.root}>
      <Label htmlFor={id} className={styles.label}>
        {spec.label}
      </Label>
      <div className={styles.row}>
        <Button
          className={styles.step}
          aria-label={`${spec.label} minus ${String(spec.step)}`}
          onClick={() => {
            step(-1);
          }}
        >
          −
        </Button>
        <Input
          id={id}
          className={styles.input}
          inputMode={spec.decimals > 0 ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={text}
          onChange={(_event, data) => {
            setText(data.value);
            const parsed = parseNumber(data.value, spec.decimals);
            if (parsed !== null) onChange(roundTo(parsed, spec.decimals));
          }}
        />
        <Button
          className={styles.step}
          aria-label={`${spec.label} plus ${String(spec.step)}`}
          onClick={() => {
            step(1);
          }}
        >
          +
        </Button>
        <span className={styles.unit}>{display?.unit ?? spec.unit}</span>
      </div>
    </div>
  );
}
