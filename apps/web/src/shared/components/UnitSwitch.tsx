import { ToggleButton, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../state/preferences-store';

const useStyles = makeStyles({
  group: { display: 'inline-flex', gap: 0, marginInlineStart: 'auto', flexShrink: 0 },
  /** A header control is still a touch target: the 44 px floor, legends ≥ 13 px. */
  button: {
    minWidth: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
  },
});

const OPTIONS = {
  mass: { label: 'Weight unit', units: ['kg', 'lb'] },
  length: { label: 'Distance unit', units: ['m', 'ft'] },
} as const;

/**
 * kg/lb or m/ft switch for a card header. Bound to the pilot's preference, so every card follows
 * the same choice.
 */
export function UnitSwitch({ kind }: { readonly kind: 'mass' | 'length' }) {
  const styles = useStyles();
  const massUnit = usePreferencesStore((state) => state.massUnit);
  const lengthUnit = usePreferencesStore((state) => state.lengthUnit);
  const setMassUnit = usePreferencesStore((state) => state.setMassUnit);
  const setLengthUnit = usePreferencesStore((state) => state.setLengthUnit);
  const current: string = kind === 'mass' ? massUnit : lengthUnit;
  const select = (unit: string) => {
    if (unit === 'kg' || unit === 'lb') setMassUnit(unit);
    else if (unit === 'm' || unit === 'ft') setLengthUnit(unit);
  };
  const { label, units } = OPTIONS[kind];
  return (
    <div role="group" aria-label={label} className={styles.group}>
      {units.map((unit) => (
        <ToggleButton
          key={unit}
          size="small"
          appearance={unit === current ? 'primary' : 'outline'}
          className={styles.button}
          checked={unit === current}
          onClick={() => {
            select(unit);
          }}
        >
          {unit}
        </ToggleButton>
      ))}
    </div>
  );
}
