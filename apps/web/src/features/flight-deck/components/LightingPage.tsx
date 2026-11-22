import { makeStyles, tokens } from '@fluentui/react-components';
import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { EXTERIOR_LIGHTS, lightOptions } from '../models/panels';
import { CabinPanels } from './CabinPanels';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { SwitchControl } from './SwitchControl';

const useStyles = makeStyles({
  /** Lights on the left, a vertical rule, cabin on the right; both columns the same height. */
  split: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'stretch',
    '@media (min-width: 1024px)': {
      gridTemplateColumns: 'minmax(0, 2fr) auto minmax(0, 1fr)',
    },
  },
  /** Light cards: equal-height rows that fill the column, no gap left under them. */
  lights: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
    gridAutoRows: '1fr',
    alignItems: 'stretch',
  },
  /** Horizontal rule when stacked, vertical rule beside the columns. */
  divider: {
    alignSelf: 'stretch',
    borderTop: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    '@media (min-width: 1024px)': {
      borderTop: 'none',
      borderLeft: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    },
  },
  /** Cabin cards stacked, stretched to the height of the light cards. */
  cabin: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingHorizontalL,
    '& > *': { flexGrow: 1 },
  },
});

/**
 * Flight Deck › Lighting (FR-FD-04): exterior lights in overhead order, one card per light so
 * each is found by its icon at a glance, then the cabin cards (signs, calls, oxygen).
 */
export function LightingPage() {
  const styles = useStyles();
  const systems = useSystems().data;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  return (
    <div className={styles.split}>
      <div className={styles.lights}>
        {EXTERIOR_LIGHTS.map(({ light, label, accessibleLabel, icon }) => (
          <ControlPanel key={light} title={label} id={`ext-lt-${light}-title`} icon={icon}>
            <SwitchControl
              label={label}
              accessibleLabel={accessibleLabel}
              hideLabel
              options={lightOptions(light)}
              value={systems.lighting[light]}
              lifecycle={commands.lifecycle([`lighting.${light}`])}
              onSelect={(position) => {
                commands.send({ type: 'lighting.set', light, position });
              }}
            />
          </ControlPanel>
        ))}
      </div>
      <div className={styles.divider} aria-hidden="true" />
      <CabinPanels className={styles.cabin} />
    </div>
  );
}
