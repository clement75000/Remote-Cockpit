import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { RUNWAY_CONDITION_CODES } from '@remote-cockpit/performance';
import { SwitchSelector, touchTarget } from '@remote-cockpit/ui';
import { useId, type ReactNode } from 'react';
import {
  RUNWAY_FIELDS,
  WEATHER_FIELDS,
  type EnvironmentDraft,
  type NumericField,
  type NumericFieldSpec,
} from '../models/performance-draft';
import { RUNWAY_CONDITION_LABELS } from '../models/performance-view';
import { NumberEntry } from './NumberEntry';
import { usePerformanceStyles } from './styles';
import { IconHeading } from '../../../shared/components/IconHeading';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { KG_PER_LB, M_PER_FT } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  fields: {
    display: 'grid',
    gap: tokens.spacingVerticalS,
    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  },
  subtitle: { margin: 0, fontSize: tokens.fontSizeBase200, letterSpacing: '0.08em' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: touchTarget.gap },
  sources: { margin: 0, paddingInlineStart: tokens.spacingHorizontalL },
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
    ...(lengthUnit === 'ft' ? { lengthM: scale('ft', M_PER_FT) } : {}),
    ...(lengthUnit === 'm' ? { elevationFt: scale('m', 1 / M_PER_FT) } : {}),
  };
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
    <section className={perf.panel} aria-labelledby={`${id}-title`}>
      <div className={perf.header}>
        <IconHeading icon="entries" id={`${id}-title`} className={perf.panelTitle}>
          {props.title}
          {draft.place ? ` · ${draft.place}` : ''}
        </IconHeading>
        <div className={perf.switches}>
          <UnitSwitch kind="mass" />
          <UnitSwitch kind="length" />
        </div>
      </div>
      <div className={styles.actions}>
        {props.onFromFlight && (
          <Button size="large" appearance="primary" onClick={props.onFromFlight}>
            {props.fromFlightLabel}
          </Button>
        )}
        <Button size="large" appearance="subtle" onClick={props.onReset}>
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
      <div className={styles.fields}>{entry(props.weight)}</div>
      <div className={perf.choices}>{props.choices}</div>
      <h3 className={mergeClasses(styles.subtitle, perf.label)}>RUNWAY</h3>
      <div className={styles.fields}>{RUNWAY_FIELDS.map(entry)}</div>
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
      <h3 className={mergeClasses(styles.subtitle, perf.label)}>WEATHER</h3>
      <div className={styles.fields}>{WEATHER_FIELDS.map(entry)}</div>
    </section>
  );
}
