import { makeStyles, tokens } from '@fluentui/react-components';
import { THRUST_DETENTS, leverAngle, type LeverAngle } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { AnnunciatorButton } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { THRUST_OPTIONS, detentAt, formatLever } from '../models/flight-controls';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';
import { ThrustQuadrant } from './ThrustQuadrant';

export interface ThrustPanelProps {
  readonly levers: NonNullable<SystemsDto>['flightControls']['thrustLevers'];
  readonly commands: FlightDeckCommands;
}

const useStyles = makeStyles({
  // The quadrant fills the card, its SYNC key beside it; the detent presets in one row below.
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    width: '100%',
    alignSelf: 'stretch',
  },
  quadrant: {
    // From 1024px the card is stretched to the cards beside it: the levers take its height.
    '@media (min-width: 1024px)': { flex: '1 1 0', minHeight: '200px' },
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: tokens.spacingHorizontalM,
    width: '100%',
  },
  // The quadrant takes what the SYNC key leaves, and may shrink below its drawing size: at
  // 100 % of the row beside the key it ran out of the card on narrower (laptop) columns.
  /**
   * The DETENT keys end level with the ENGINES card's FIRE / FAULT light beside them, whose
   * status caption (gap + one caption line, control-styles `caption`) sits below it.
   */
  detent: { marginBottom: `calc(${tokens.spacingVerticalXS} + ${tokens.lineHeightBase300})` },
  lever: {
    flex: '1 1 0',
    minWidth: 0,
    display: 'flex',
    justifyContent: 'center',
    '@media (min-width: 1024px)': { position: 'relative', alignSelf: 'stretch' },
  },
});

/** The lifecycle of any thrust lever command, for one status line. */
const TARGETS = ['thrust.levers', 'thrust.lever1', 'thrust.lever2'];

/**
 * The thrust levers: detent keys for both levers, and the quadrant to drag them. With SYNC on
 * (the default) a lever moved from the app takes the other with it; off, each moves alone.
 * What the levers show is the aircraft's read-back.
 */
export function ThrustPanel({ levers, commands }: ThrustPanelProps) {
  const styles = useStyles();
  const { lever1, lever2 } = levers;
  const sync = usePreferencesStore((state) => state.thrustLeverSync);
  const setSync = usePreferencesStore((state) => state.setThrustLeverSync);
  const together = detentAt(lever1) === detentAt(lever2) ? detentAt(lever1) : null;
  const shown =
    formatLever(lever1) === formatLever(lever2)
      ? formatLever(lever1)
      : `${formatLever(lever1)} / ${formatLever(lever2)}`;
  /** Reverse is selected on both levers together, whichever lever the hand is on. */
  const set = (angle: LeverAngle, lever?: 1 | 2) => {
    commands.send(
      lever === undefined || angle < THRUST_DETENTS.idle
        ? { type: 'thrust.set', angle }
        : { type: 'thrust.set', angle, lever },
    );
  };
  return (
    <ControlPanel title="THRUST LEVERS" id="thrust-title" tall fill>
      <div className={styles.body}>
        <div className={styles.quadrant}>
          <div className={styles.lever}>
            <ThrustQuadrant lever1={lever1} lever2={lever2} sync={sync} onSet={set} />
          </div>
          <AnnunciatorButton
            label="SYNC"
            accessibleName="Move both thrust levers together"
            state={sync ? 'on' : 'off'}
            onPress={() => {
              setSync(!sync);
            }}
          />
        </div>
        <div className={styles.detent}>
          <SwitchControl
            label="DETENT"
            accessibleLabel="Thrust lever detent"
            options={THRUST_OPTIONS}
            value={together}
            stretch
            {...(together === null ? { note: shown } : {})}
            lifecycle={commands.lifecycle(TARGETS)}
            onSelect={(detent) => {
              set(leverAngle(THRUST_DETENTS[detent]));
            }}
          />
        </div>
      </div>
    </ControlPanel>
  );
}
