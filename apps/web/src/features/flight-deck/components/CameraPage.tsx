import { makeStyles, tokens } from '@fluentui/react-components';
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
  // One column on a phone. From 720px: NOW SHOWING across the top, MODE beside VIEWS (sharing
  // one height), TRAVELLING across the bottom.
  grid: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'start',
    '@media (min-width: 720px)': {
      gridTemplateColumns: 'minmax(16rem, 1fr) minmax(0, 2fr)',
      alignItems: 'stretch',
      '& > :first-child, & > :last-child': { gridColumn: '1 / -1' },
    },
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
    <div className={styles.grid}>
      <CameraNowPanel
        camera={camera}
        commands={commands}
        back={back && previous ? { target: previous, go: back } : null}
        running={running}
      />
      <ControlPanel title="MODE" id="camera-mode-title" icon="cameraMode" camera={false} top>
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
      </ControlPanel>
      <CameraViewsPanel camera={camera} lifecycle={viewLifecycle} onSelect={select} />
      <CameraTravelPanel camera={camera} commands={commands} running={running} />
    </div>
  );
}
