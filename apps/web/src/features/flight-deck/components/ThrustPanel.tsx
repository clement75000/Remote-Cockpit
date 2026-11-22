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
  body: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, width: '100%' },
  quadrant: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: tokens.spacingHorizontalM,
    width: '100%',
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
    <ControlPanel title="THRUST LEVERS" id="thrust-title" tall>
      <div className={styles.body}>
        <div className={styles.quadrant}>
          <ThrustQuadrant lever1={lever1} lever2={lever2} sync={sync} onSet={set} />
          <AnnunciatorButton
            label="SYNC"
            accessibleName="Move both thrust levers together"
            state={sync ? 'on' : 'off'}
            onPress={() => {
              setSync(!sync);
            }}
          />
        </div>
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
    </ControlPanel>
  );
}
