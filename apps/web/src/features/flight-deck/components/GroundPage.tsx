import { makeStyles, tokens } from '@fluentui/react-components';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { AircraftGroundView } from './AircraftGroundView';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { PushbackPanel } from './PushbackPanel';

const useStyles = makeStyles({
  /**
   * AIRCRAFT beside PUSHBACK, one height, from tablet portrait; stacked on phones. Two cards only:
   * past 80rem the pair stays centred rather than spreading the drawing and sliders over the screen.
   */
  /** The pair lays out on its own width, not the screen's. */
  frame: { containerType: 'inline-size', minWidth: 0 },
  page: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'stretch',
    maxWidth: '80rem',
    marginInline: 'auto',
    // AIRCRAFT takes the larger share: the drawing spreads its chips over the width it gets;
    // PUSHBACK keeps 280 px, enough for its keys and sliders.
    '@container (min-width: 600px)': { gridTemplateColumns: 'minmax(0, 3fr) minmax(280px, 2fr)' },
  },
});

/**
 * Airport › SERVICES: the aircraft seen from above with its doors, vehicles, fuel and boarding
 * (#117), where every door (FR-FD-08) and ground service (jet bridge, GPU, baggage and catering
 * trucks) is worked, and the pushback tug beside it. The brakes are on Aircraft › F/CTL; the
 * parking brake is repeated under PUSHBACK.
 */
export function GroundPage() {
  const styles = useStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  return (
    <div className={styles.frame}>
      <div className={styles.page}>
        <AircraftGroundView
          systems={systems}
          commands={commands}
          doorsControllable={can('doors')}
          servicesControllable={can('groundServices')}
        />
        {can('pushback') ? <PushbackPanel systems={systems} commands={commands} /> : null}
        <GuardDialog commands={commands} />
      </div>
    </div>
  );
}
