import { makeStyles, tokens } from '@fluentui/react-components';
import { THRUST_DETENTS, leverAngle, type LeverAngle } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { AnnunciatorButton } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { THRUST_OPTIONS, detentAt } from '../models/flight-controls';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';
import { ThrustQuadrant } from './ThrustQuadrant';

export interface ThrustPanelProps {
  readonly levers: NonNullable<SystemsDto>['flightControls']['thrustLevers'];
  /** Degrees, positive = nose up: the trim wheels beside the levers. */
  readonly pitchTrim: number;
  readonly commands: FlightDeckCommands;
}

const useStyles = makeStyles({
  // The quadrant fills the card; under it SYNC, then the detent presets in one row.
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
    width: '100%',
  },
  /** The DETENT caption and the small SYNC key on one line over the detent keys. */
  detentHead: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    marginBottom: `calc(-1 * ${tokens.spacingVerticalS})`,
  },
  /**
   * The DETENT keys end level with the ENGINES card's FIRE / FAULT light beside them, whose
   * status caption (gap + one caption line, control-styles `caption`) sits below it.
   */
  detent: { marginBottom: `calc(${tokens.spacingVerticalXS} + ${tokens.lineHeightBase300})` },
  lever: {
    flex: '1 1 auto',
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
export function ThrustPanel({ levers, pitchTrim, commands }: ThrustPanelProps) {
  const styles = useStyles();
  const control = useControlStyles();
  const { lever1, lever2 } = levers;
  const sync = usePreferencesStore((state) => state.thrustLeverSync);
  const setSync = usePreferencesStore((state) => state.setThrustLeverSync);
  const together = detentAt(lever1) === detentAt(lever2) ? detentAt(lever1) : null;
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
            <ThrustQuadrant
              lever1={lever1}
              lever2={lever2}
              sync={sync}
              onSet={set}
              pitchTrim={pitchTrim}
              onTrim={(angle) => {
                commands.send({ type: 'trim.pitch', angle });
              }}
            />
          </div>
        </div>
        <div className={styles.detentHead}>
          <span className={control.caption} aria-hidden="true">
            DETENT
          </span>
          <AnnunciatorButton
            label="SYNC"
            size="minimum"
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
            hideLabel
            accessibleLabel="Thrust lever detent"
            options={THRUST_OPTIONS}
            value={together}
            stretch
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
