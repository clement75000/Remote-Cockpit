import { Button, Input, Label, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { useId } from 'react';
import {
  DRAFT_FIELDS,
  parseEntry,
  type DraftField,
  type LoadsheetDraft,
} from '../models/loadsheet-view';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { massFromKg, massToKg } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  /** The entries adapt to the card's own width, not the screen's (docs/architecture/17 §7). */
  entries: { containerType: 'inline-size', minWidth: 0 },
  /**
   * One column grid shared by every row (subgrid), so labels, keys, fields and units line up
   * whatever the label's length; the field takes the spare width, not a gap after the label.
   */
  grid: {
    display: 'grid',
    gridTemplateColumns: `max-content ${touchTarget.standard} minmax(4.5rem, 12rem) ${touchTarget.standard} max-content`,
    justifyContent: 'start',
    columnGap: touchTarget.gap,
    rowGap: touchTarget.gap,
    alignItems: 'center',
    // Narrow cards (phones): the label above, the stepper below across the full width.
    '@container (max-width: 349px)': {
      gridTemplateColumns: `${touchTarget.standard} minmax(0, 1fr) ${touchTarget.standard} max-content`,
      justifyContent: 'stretch',
      rowGap: tokens.spacingVerticalS,
    },
  },
  row: {
    display: 'grid',
    gridTemplateColumns: 'subgrid',
    gridColumn: '1 / -1',
    alignItems: 'center',
    rowGap: tokens.spacingVerticalXXS,
  },
  label: {
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    '@container (max-width: 349px)': { gridColumn: '1 / -1' },
  },
  step: { minWidth: touchTarget.standard, minHeight: touchTarget.standard, userSelect: 'none' },
  input: {
    minWidth: 0,
    minHeight: touchTarget.standard,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
  },
  unit: { color: tokens.colorNeutralForeground3, whiteSpace: 'nowrap' },
  // Down by the hand when the card is taller than its rows; CLEAR kept apart from FROM OFP.
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: touchTarget.gap,
    marginTop: 'auto',
  },
  action: { minHeight: touchTarget.standard },
  clear: { marginInlineStart: 'auto' },
});

export interface LoadEntryPanelProps {
  readonly draft: LoadsheetDraft;
  readonly seats: number;
  readonly onChange: (field: DraftField, value: number) => void;
  /** `null` when the active plan has no OFP load figures. */
  readonly onFromOfp: (() => void) | null;
  readonly onClear: () => void;
  /** Placement in the page's grid. */
  readonly className?: string | undefined;
}

/** The loadsheet entries (W-5): typed or stepped with the ± keys. Presentational. */
export function LoadEntryPanel({
  draft,
  seats,
  onChange,
  onFromOfp,
  onClear,
  className,
}: LoadEntryPanelProps) {
  const styles = useStyles();
  const id = useId();
  const massUnit = usePreferencesStore((state) => state.massUnit);
  return (
    <Card
      id={`${id}-title`}
      icon="entries"
      title="LOAD"
      density="comfortable"
      className={className}
      actions={<UnitSwitch kind="mass" />}
    >
      <div className={styles.entries}>
        <div className={styles.grid}>
          {DRAFT_FIELDS.map(({ field, label, unit, step }) => {
            const inputId = `${id}-${field}`;
            // Draft values are kg; masses are shown, typed and stepped in the pilot's unit.
            const mass = unit === 'kg';
            const value = mass ? massFromKg(draft[field], massUnit) : draft[field];
            const set = (shown: number) => {
              onChange(field, mass ? Math.round(massToKg(Math.max(0, shown), massUnit)) : shown);
            };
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
                    set(value - step);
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
                    if (parsed !== null) set(parsed);
                  }}
                />
                <Button
                  className={styles.step}
                  aria-label={`${label} plus ${String(step)}`}
                  onClick={() => {
                    set(value + step);
                  }}
                >
                  +
                </Button>
                <span className={styles.unit}>
                  {field === 'passengers' ? `/${String(seats)}` : mass ? massUnit : unit}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className={styles.actions}>
        {onFromOfp && (
          <Button className={styles.action} size="large" onClick={onFromOfp}>
            FROM OFP
          </Button>
        )}
        <Button
          className={mergeClasses(styles.action, styles.clear)}
          size="large"
          appearance="subtle"
          onClick={onClear}
        >
          CLEAR
        </Button>
      </div>
    </Card>
  );
}
