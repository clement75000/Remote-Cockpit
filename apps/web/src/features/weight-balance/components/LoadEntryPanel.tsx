import { Button, Input, Label, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { useId } from 'react';
import {
  DRAFT_FIELDS,
  parseEntry,
  type DraftField,
  type LoadsheetDraft,
} from '../models/loadsheet-view';
import { useWeightBalanceStyles } from './styles';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  grid: { display: 'grid', gap: tokens.spacingVerticalS },
  row: {
    display: 'grid',
    gridTemplateColumns: 'minmax(96px, 1fr) auto minmax(80px, 120px) auto auto',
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
  actions: { display: 'flex', flexWrap: 'wrap', gap: touchTarget.gap },
});

export interface LoadEntryPanelProps {
  readonly draft: LoadsheetDraft;
  readonly seats: number;
  readonly onChange: (field: DraftField, value: number) => void;
  /** `null` when the active plan has no OFP load figures. */
  readonly onFromOfp: (() => void) | null;
  readonly onClear: () => void;
}

/** The loadsheet entries (W-5): typed or stepped with the ± keys. Presentational. */
export function LoadEntryPanel({
  draft,
  seats,
  onChange,
  onFromOfp,
  onClear,
}: LoadEntryPanelProps) {
  const styles = useStyles();
  const wb = useWeightBalanceStyles();
  const id = useId();
  return (
    <section className={wb.panel} aria-labelledby={`${id}-title`}>
      <IconHeading icon="entries" id={`${id}-title`} className={wb.panelTitle}>
        LOAD
      </IconHeading>
      <div className={styles.grid}>
        {DRAFT_FIELDS.map(({ field, label, unit, step }) => {
          const inputId = `${id}-${field}`;
          const value = draft[field];
          return (
            <div key={field} className={styles.row}>
              <Label htmlFor={inputId} className={styles.label}>
                {label}
              </Label>
              <Button
                className={styles.step}
                aria-label={`${label} minus ${String(step)}`}
                disabled={value <= 0}
                onClick={() => {
                  onChange(field, value - step);
                }}
              >
                −
              </Button>
              <Input
                id={inputId}
                className={styles.input}
                inputMode="numeric"
                autoComplete="off"
                value={String(value)}
                onChange={(_event, data) => {
                  const parsed = data.value.trim() === '' ? 0 : parseEntry(data.value);
                  if (parsed !== null) onChange(field, parsed);
                }}
              />
              <Button
                className={styles.step}
                aria-label={`${label} plus ${String(step)}`}
                onClick={() => {
                  onChange(field, value + step);
                }}
              >
                +
              </Button>
              <span className={styles.unit}>
                {field === 'passengers' ? `/${String(seats)}` : unit}
              </span>
            </div>
          );
        })}
      </div>
      <div className={styles.actions}>
        {onFromOfp && (
          <Button size="large" onClick={onFromOfp}>
            FROM OFP
          </Button>
        )}
        <Button size="large" appearance="subtle" onClick={onClear}>
          CLEAR
        </Button>
      </div>
    </section>
  );
}
