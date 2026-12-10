import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { RUNWAY_CONDITION_CODES } from '@remote-cockpit/performance';
import { SwitchSelector, touchTarget, visuallyHidden } from '@remote-cockpit/ui';
import { useId, type ReactNode } from 'react';
import {
  LENGTH_FIELDS,
  WEATHER_FIELDS,
  type EnvironmentDraft,
  type NumericField,
  type NumericFieldSpec,
} from '../models/performance-draft';
import { RUNWAY_CONDITION_LABELS } from '../models/performance-view';
import { NumberEntry } from './NumberEntry';
import { ROW_LAYOUT, usePerformanceStyles } from './styles';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { KG_PER_LB, M_PER_FT } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

/** RUNWAY beside WEATHER, in rows: wide panels only. */
const SIDE_BY_SIDE = '@container perf-fields (min-width: 740px)';
/** Label, −, field, +, unit: one grid per group, its rows are the entries (subgrid). */
const ROW_COLUMNS = `minmax(6.5rem, max-content) ${touchTarget.standard} minmax(4rem, 5.5rem) ${touchTarget.standard} max-content`;

const useStyles = makeStyles({
  /** The entries adapt to the panel's own width (docs/architecture/17 §7). */
  body: {
    containerType: 'inline-size',
    containerName: 'perf-fields',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    minWidth: 0,
  },
  /** The weight and the prefill keys share a row; RESET kept apart, at the far end. */
  top: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: touchTarget.gap },
  /**
   * Compact, so the prefill keys fit beside it; stacked, `minWidth: 0` stops the field's
   * intrinsic width (Fluent's input) from stretching the group past the panel.
   */
  weight: {
    flex: '0 1 15rem',
    minWidth: 0,
    // In rows every track is sized: the group takes that width, shrinking (the field) when alone.
    [ROW_LAYOUT]: { flex: '0 1 auto' },
  },
  action: { minHeight: touchTarget.standard },
  reset: { marginInlineStart: 'auto' },
  groups: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    [SIDE_BY_SIDE]: {
      display: 'grid',
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      columnGap: tokens.spacingHorizontalL,
    },
  },
  /** A group of entries: a grid of fields, or (wide) one row per entry. */
  group: {
    display: 'grid',
    gap: tokens.spacingVerticalS,
    // Two fields abreast from 424 px (2 × 13rem + gap): two keys and a five-digit field.
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 13rem), 1fr))',
    alignContent: 'start',
    [ROW_LAYOUT]: {
      gridTemplateColumns: ROW_COLUMNS,
      columnGap: touchTarget.gap,
      rowGap: touchTarget.gap,
      justifyContent: 'start',
    },
  },
  subtitle: { margin: 0, gridColumn: '1 / -1' },
  /** What FROM FLIGHT filled: one line of "a · b · c" (a list for assistive tech), not three. */
  sources: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalS,
    '& > li + li::before': { content: '"·"', marginInlineEnd: tokens.spacingHorizontalS },
  },
  /**
   * RUNWAY / WEATHER: wide panels set the groups side by side, where the row labels (RWY LENGTH,
   * WIND DIR…) already say it; the caption stays for screen readers only, and gives back a row.
   */
  subtitleWide: {
    [SIDE_BY_SIDE]: visuallyHidden,
  },
});

type Draft = EnvironmentDraft & { readonly weightKg: number };

const CONDITION_OPTIONS = RUNWAY_CONDITION_CODES.map((code) => ({
  value: String(code),
  label: `${String(code)} ${RUNWAY_CONDITION_LABELS[code]}`,
}));

interface UnitDisplay {
  readonly unit: string;
  readonly fromBase: (value: number) => number;
  readonly toBase: (shown: number) => number;
}
const scale = (unit: string, factor: number): UnitDisplay => ({
  unit,
  fromBase: (value) => value / factor,
  toBase: (shown) => shown * factor,
});

const conditionOf = (value: string) =>
  RUNWAY_CONDITION_CODES.find((code) => String(code) === value);

export interface EntriesPanelProps {
  readonly title: string;
  readonly weight: NumericFieldSpec;
  /** The page's runway entries (`RUNWAY_FIELDS.takeoff` or `.landing`). */
  readonly runwayFields: readonly NumericFieldSpec[];
  readonly draft: Draft;
  readonly onChange: (
    patch: Partial<Record<NumericField, number>> & Partial<Pick<Draft, 'condition'>>,
  ) => void;
  /** Flaps, thrust or braking choices of the page. */
  readonly choices: ReactNode;
  /** `null` without an active flight plan. */
  readonly onFromFlight: (() => void) | null;
  readonly fromFlightLabel: string;
  readonly onReset: () => void;
  /** What FROM FLIGHT filled, from where. */
  readonly sources: readonly string[];
}

/** The entries of a takeoff or landing calculation: weight, choices, runway, weather. */
export function EntriesPanel(props: EntriesPanelProps) {
  const { draft, onChange } = props;
  const styles = useStyles();
  const perf = usePerformanceStyles();
  const id = useId();
  const massUnit = usePreferencesStore((state) => state.massUnit);
  const lengthUnit = usePreferencesStore((state) => state.lengthUnit);
  // Stored in kg, m and ft (elevation); shown in the pilot's units.
  const displays: Partial<Record<NumericField, UnitDisplay>> = {
    ...(massUnit === 'lb' ? { weightKg: scale('lb', KG_PER_LB) } : {}),
    ...(lengthUnit === 'm' ? { elevationFt: scale('m', 1 / M_PER_FT) } : {}),
  };
  if (lengthUnit === 'ft') for (const name of LENGTH_FIELDS) displays[name] = scale('ft', M_PER_FT);
  const entry = (spec: NumericFieldSpec) => (
    <NumberEntry
      key={spec.field}
      spec={spec}
      {...(displays[spec.field] ? { display: displays[spec.field] } : {})}
      value={draft[spec.field]}
      onChange={(value) => {
        onChange({ [spec.field]: value });
      }}
    />
  );
  return (
    <Card
      id={`${id}-title`}
      icon="entries"
      title={
        <>
          {props.title}
          {draft.place ? ` · ${draft.place}` : ''}
        </>
      }
      density="regular"
      actions={
        <>
          <UnitSwitch kind="mass" />
          <UnitSwitch kind="length" />
        </>
      }
    >
      <div className={styles.body}>
        <div className={styles.top}>
          <div className={mergeClasses(styles.group, styles.weight)}>{entry(props.weight)}</div>
          {props.onFromFlight && (
            <Button
              className={styles.action}
              size="large"
              appearance="primary"
              onClick={props.onFromFlight}
            >
              {props.fromFlightLabel}
            </Button>
          )}
          <Button
            className={mergeClasses(styles.action, styles.reset)}
            size="large"
            appearance="subtle"
            onClick={props.onReset}
          >
            RESET
          </Button>
        </div>
        {props.sources.length > 0 && (
          <ul className={mergeClasses(styles.sources, perf.muted)} aria-label="Prefilled from">
            {props.sources.map((source) => (
              <li key={source}>{source}</li>
            ))}
          </ul>
        )}
        {/* The selectors together: the page's choices, then the runway condition. */}
        <div className={perf.choices}>
          {props.choices}
          <SwitchSelector
            label="RWY CONDITION (RWYCC)"
            accessibleLabel="Runway condition code"
            options={CONDITION_OPTIONS}
            value={String(draft.condition)}
            onSelect={(value) => {
              const condition = conditionOf(value);
              if (condition !== undefined) onChange({ condition });
            }}
          />
        </div>
        <div className={styles.groups}>
          <section className={styles.group} aria-labelledby={`${id}-runway`}>
            <h3
              id={`${id}-runway`}
              className={mergeClasses(styles.subtitle, perf.label, styles.subtitleWide)}
            >
              RUNWAY
            </h3>
            {props.runwayFields.map(entry)}
          </section>
          <section className={styles.group} aria-labelledby={`${id}-weather`}>
            <h3
              id={`${id}-weather`}
              className={mergeClasses(styles.subtitle, perf.label, styles.subtitleWide)}
            >
              WEATHER
            </h3>
            {WEATHER_FIELDS.map(entry)}
          </section>
        </div>
      </div>
    </Card>
  );
}
