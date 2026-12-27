import { ToggleButton, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  group: { display: 'inline-flex', gap: 0, marginInlineStart: 'auto', flexShrink: 0 },
  button: {
    minWidth: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
  },
});

const VIEWS = [
  { id: 'profile', label: 'PROFILE' },
  { id: '3d', label: '3D' },
] as const;

/** Side view or 3D, remembered as the pilot's preference. */
export function VnavViewSwitch() {
  const styles = useStyles();
  const view = usePreferencesStore((state) => state.vnavView);
  const setView = usePreferencesStore((state) => state.setVnavView);
  return (
    <div role="group" aria-label="Vertical profile view" className={styles.group}>
      {VIEWS.map(({ id, label }) => (
        <ToggleButton
          key={id}
          size="small"
          appearance={id === view ? 'primary' : 'outline'}
          className={styles.button}
          checked={id === view}
          onClick={() => {
            setView(id);
          }}
        >
          {label}
        </ToggleButton>
      ))}
    </div>
  );
}
