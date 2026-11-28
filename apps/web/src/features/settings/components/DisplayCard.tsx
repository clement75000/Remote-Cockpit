import { Body1, Radio, RadioGroup, Switch, makeStyles, tokens } from '@fluentui/react-components';
import { isDensity, touchTarget, type Density } from '@remote-cockpit/ui';
import {
  PINNABLE_PAGES,
  useLayoutStore,
  type PinnablePage,
} from '../../../shared/state/layout-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const PIN_LABELS: Readonly<Record<PinnablePage, string>> = {
  '/ops/checklists': 'Checklist',
  '/flight/fcu': 'FCU',
  '/flight/map': 'Moving map',
  '/flight/plan': 'Flight plan',
  '/flight/radio': 'Radios',
  '/flight/vnav': 'VNAV',
};

const isPinnable = (value: string): value is PinnablePage =>
  (PINNABLE_PAGES as readonly string[]).includes(value);

const DENSITY_OPTIONS: readonly {
  readonly value: Density;
  readonly label: string;
  readonly hint: string;
}[] = [
  { value: 'comfortable', label: 'Comfortable', hint: 'Tablets: 56 px keys, 64 px controls' },
  { value: 'compact', label: 'Compact', hint: 'Mouse and second monitors' },
  { value: 'cockpit', label: 'Cockpit', hint: 'Mounted touchscreens: +25 %' },
];

const useStyles = makeStyles({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
  },
  option: { minHeight: touchTarget.standard },
  radio: {
    display: 'flex',
    alignItems: 'center',
    minHeight: touchTarget.standard,
    '& .fui-Radio__indicator, & .fui-Radio__label': { marginBlock: 0 },
  },
  hint: { color: tokens.colorNeutralForeground3 },
});

/** Settings › Preferences › Display (docs/architecture/17 §6.3–§7): sizes, text, wake lock. */
export function DisplayCard() {
  const styles = useStyles();
  const prefs = usePreferencesStore();
  const pinned = useLayoutStore((state) => state.pinned);
  const setPinned = useLayoutStore((state) => state.setPinned);
  return (
    <div className={styles.card}>
      <RadioGroup
        aria-label="Touch target size"
        value={prefs.density}
        onChange={(_, data) => {
          if (isDensity(data.value)) prefs.setDensity(data.value);
        }}
      >
        {DENSITY_OPTIONS.map((option) => (
          <Radio
            key={option.value}
            className={styles.radio}
            value={option.value}
            label={
              <>
                {option.label} <span className={styles.hint}>· {option.hint}</span>
              </>
            }
          />
        ))}
      </RadioGroup>
      <Switch
        className={styles.option}
        checked={prefs.largeText}
        label="Large text (×1.25, with cockpit-size keys)"
        onChange={(_, data) => {
          prefs.setLargeText(data.checked);
        }}
      />
      <Switch
        className={styles.option}
        checked={prefs.wakeLock}
        label="Keep the screen awake while connected to the simulator"
        onChange={(_, data) => {
          prefs.setWakeLock(data.checked);
        }}
      />
      <Switch
        className={styles.option}
        checked={prefs.haptics}
        label="Vibrate on a confirmed press (where supported)"
        onChange={(_, data) => {
          prefs.setHaptics(data.checked);
        }}
      />
      <Switch
        className={styles.option}
        checked={prefs.confirmDestructive}
        label="Ask for confirmation before guarded or destructive actions"
        onChange={(_, data) => {
          prefs.setConfirmDestructive(data.checked);
        }}
      />
      <RadioGroup
        aria-label="Second pane on ultrawide screens (1920 px and wider)"
        value={pinned ?? 'none'}
        onChange={(_, data) => {
          setPinned(isPinnable(data.value) ? data.value : null);
        }}
      >
        <span className={styles.hint}>Second pane on ultrawide screens (≥ 1920 px)</span>
        <Radio className={styles.radio} value="none" label="None" />
        {PINNABLE_PAGES.map((page) => (
          <Radio key={page} className={styles.radio} value={page} label={PIN_LABELS[page]} />
        ))}
      </RadioGroup>
      <Body1 as="p" className={styles.hint}>
        At night, use the Night theme (moon key in the status strip) and the lowest screen
        brightness.
      </Body1>
    </div>
  );
}
