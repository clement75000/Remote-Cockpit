import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import { aviationVars } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CABIN_SIGNS, lightOptions } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { ToggleSwitchControl } from './ToggleSwitch';

/** The three signs spread over the card in equal columns, titles on one line (was bunched left). */
const useStyles = makeStyles({
  grid: {
    width: '100%',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 7rem), 1fr))',
    columnGap: tokens.spacingHorizontalXL,
    rowGap: tokens.spacingVerticalM,
    alignItems: 'start',
    // One row of three: the white line printed between NO SMOKING and EMER EXIT LT, in the
    // middle of the gap before the third column.
    '@container (min-width: 24rem)': {
      position: 'relative',
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      // Each switch in the middle of its column: the line has room either side.
      justifyItems: 'center',
      '::after': {
        content: '""',
        position: 'absolute',
        top: tokens.spacingVerticalXS,
        bottom: tokens.spacingVerticalXS,
        left: `calc((100% - 2 * ${tokens.spacingHorizontalXL}) * 2 / 3 + 1.5 * ${tokens.spacingHorizontalXL} - ${tokens.strokeWidthThick} / 2)`,
        width: tokens.strokeWidthThick,
        backgroundColor: aviationVars.avPanelLegend,
      },
    },
  },
  /** Size container: the separator shows once the three signs share one row. */
  container: { width: '100%', containerType: 'inline-size' },
});

export interface SignsPanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
}

/** Overhead SIGNS panel, under INT LT: SEAT BELTS, NO SMOKING, EMER EXIT LT. */
export function SignsPanel({ systems, commands }: SignsPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="SIGNS" id="signs-title">
      <div className={styles.container}>
        <div className={styles.grid}>
          {CABIN_SIGNS.map(({ light, label, accessibleLabel, handle }) => (
            <ToggleSwitchControl
              key={light}
              handle={handle}
              label={label}
              accessibleLabel={accessibleLabel}
              options={lightOptions(light)}
              value={systems.lighting[light]}
              lifecycle={commands.lifecycle([`lighting.${light}`])}
              onSelect={(position) => {
                commands.send({ type: 'lighting.set', light, position });
              }}
            />
          ))}
        </div>
      </div>
    </ControlPanel>
  );
}
