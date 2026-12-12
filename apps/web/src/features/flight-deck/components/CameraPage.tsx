import { makeStyles, tokens } from '@fluentui/react-components';
import { CardDensityContext } from '../../../shared/components/Card';
import { useNow } from '../../../shared/hooks/use-now';
import { useCamera, useCameraJump } from '../hooks/use-camera';
import { useCommandLog, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  CAMERA_MODE_OPTIONS,
  isSelectableMode,
  parseTargetKey,
  runningTravel,
} from '../models/camera';
import { useCameraShortcutsStore } from '../state/camera-shortcuts-store';
import { CameraNowPanel } from './CameraNowPanel';
import { CameraTravelPanel } from './CameraTravelPanel';
import { CameraViewsPanel } from './CameraViewsPanel';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { SwitchControl } from './SwitchControl';

const NO_AIRCRAFT_NOTICE =
  'No aircraft in the world: the cameras work once a flight is loaded (not in the menus or the world map).';

const useStyles = makeStyles({
  /** Measured by the grid: the page lays out by the room it has, not by the viewport. */
  page: { containerType: 'inline-size' },
  // Stacked, each card full width (MODE on one row, the VIEW tabs on one row on a tablet). From
  // 64rem: NOW SHOWING across the top, MODE beside VIEWS (one height), TRAVELLING across the bottom.
  // MODE keeps its keys on two rows (21rem), VIEWS its five tabs on one (42rem).
  grid: {
    display: 'grid',
    // A little closer than the other pages, as on F/CTL: the whole page fits a tablet.
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'start',
    '@container (min-width: 64rem)': {
      gridTemplateColumns: 'minmax(21rem, 1fr) minmax(42rem, 2.5fr)',
      alignItems: 'stretch',
      '& > :first-child, & > :last-child': { gridColumn: '1 / -1' },
    },
  },
  /** MODE keys share each row they wrap onto: both edges of the card line up. */
  modeKeys: {
    width: '100%',
    '& [role="group"] > button': { flexGrow: 1 },
  },
});

/**
 * CAM › VIEWS: what the simulator shows now, every camera one or two touches away (mode, then a
 * family of numbered views), and cinematic travelling plans around the aircraft. FOLLOW for card
 * shortcuts is in Settings › Preferences › Cameras.
 */
export function CameraPage() {
  const styles = useStyles();
  const commands = useFlightDeckCommands();
  const { jump, back } = useCameraJump(commands);
  const previous = useCameraShortcutsStore((state) => state.previous);
  const camera = useCamera();
  const log = useCommandLog().data;
  const now = useNow(500);
  const deckRead = useSystems().data !== undefined;
  // The flight deck is read but the cameras are not: the simulator is in a menu, the world map
  // or the hangar, with no aircraft in the world.
  if (!camera) return <ControlsUnavailable {...(deckRead ? { notice: NO_AIRCRAFT_NOTICE } : {})} />;
  const running = runningTravel(log, camera, now);
  const viewLifecycle = commands.lifecycle(['camera.view']);
  const select = (key: string) => {
    const target = parseTargetKey(key);
    if (target) jump(target);
  };

  return (
    // Compact cards, as on OVHD and F/CTL: with nineteen travelling plans the page still fits an
    // iPad, landscape and portrait.
    <CardDensityContext.Provider value="compact">
      <div className={styles.page}>
        <div className={styles.grid}>
          <CameraNowPanel
            camera={camera}
            commands={commands}
            back={back && previous ? { target: previous, go: back } : null}
            running={running}
          />
          <ControlPanel title="MODE" id="camera-mode-title" icon="cameraMode" camera={false} top>
            <div className={styles.modeKeys}>
              <SwitchControl
                label="MODE"
                accessibleLabel="Camera mode"
                hideLabel
                options={CAMERA_MODE_OPTIONS}
                value={isSelectableMode(camera.mode) ? camera.mode : null}
                lifecycle={viewLifecycle}
                onSelect={(mode) => {
                  jump({ kind: 'mode', mode });
                }}
              />
            </div>
          </ControlPanel>
          <CameraViewsPanel camera={camera} lifecycle={viewLifecycle} onSelect={select} />
          <CameraTravelPanel camera={camera} commands={commands} running={running} />
        </div>
      </div>
    </CardDensityContext.Provider>
  );
}
