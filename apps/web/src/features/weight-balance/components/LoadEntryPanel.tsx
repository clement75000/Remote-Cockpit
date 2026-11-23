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
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { massFromKg, massToKg } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  grid: { display: 'grid', gap: tokens.spacingVerticalS },
  row: {
    display: 'grid',
    gridTemplateColumns: 'minmax(96px, 1fr) auto minmax(80px, 120px) auto 48px',
    alignItems: 'center',
    gap: touchTarget.gap,
    // Phones: the label above, the stepper below across the full width.
    '@media (max-width: 599px)': {
      gridTemplateColumns: 'auto minmax(0, 1fr) auto 48px',
      rowGap: tokens.spacingVerticalXXS,
    },
  },
  label: {
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    '@media (max-width: 599px)': { gridColumn: '1 / -1' },
  },
  step: { minWidth: touchTarget.standard, minHeight: touchTarget.standard },
  input: {
    minWidth: 0,
    minHeight: touchTarget.standard,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
  },
  // One fixed width ("/174" and "kg" alike), so every row's keys line up.
  unit: { color: tokens.colorNeutralForeground3, whiteSpace: 'nowrap' },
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
  const massUnit = usePreferencesStore((state) => state.massUnit);
  return (
    <section className={wb.panel} aria-labelledby={`${id}-title`}>
      <div className={wb.header}>
        <IconHeading icon="entries" id={`${id}-title`} className={wb.panelTitle}>
          LOAD
        </IconHeading>
        <UnitSwitch kind="mass" />
      </div>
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
