import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ArrowCounterclockwise20Regular, ArrowUndo20Regular } from '@fluentui/react-icons';
import type { CameraViewType } from '@remote-cockpit/domain';
import type { IconName } from '../../../shared/icons';
import { useCamera, useCameraJump } from '../hooks/use-camera';
import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CAMERA_MODE_OPTIONS, isSelectableMode, parseTargetKey } from '../models/camera';
import { CameraTravelPanel } from './CameraTravelPanel';
import { CameraViewsPanel } from './CameraViewsPanel';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

const VIEW_PANELS: readonly {
  readonly type: CameraViewType;
  readonly title: string;
  readonly icon: IconName;
}[] = [
  { type: 'pilot', title: 'COCKPIT SEATS', icon: 'cameraSeats' },
  { type: 'quickview', title: 'QUICKVIEWS', icon: 'cameraQuickviews' },
  { type: 'instrument', title: 'INSTRUMENTS', icon: 'cameraInstruments' },
  { type: 'externalQuickview', title: 'EXTERNAL VIEWS', icon: 'cameraExternal' },
  { type: 'fixed', title: 'AIRCRAFT CAMERAS', icon: 'cameraFixed' },
];

const NO_AIRCRAFT_NOTICE =
  'No aircraft in the world: the cameras work once a flight is loaded (not in the menus or the world map).';

const useStyles = makeStyles({
  // Cards in a row share one height, so rows line up. From 1024px a fixed grid: mode, seats
  // and quickviews on top; the instruments (the most keys) across two columns, then external
  // and the aircraft's fixed cameras (two columns);
  // the travelling plans across the whole width at the bottom.
  grid: {
    alignItems: 'stretch',
    '@media (min-width: 1024px)': {
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      '& > :nth-child(4)': { gridColumn: 'span 2' },
      '& > :nth-child(6)': { gridColumn: 'span 2' },
      '& > :last-child': { gridColumn: '1 / -1' },
    },
    gap: tokens.spacingHorizontalL,
  },
});

/**
 * CAM › VIEWS: every simulator camera one touch away (mode, seats, instrument close-ups and
 * quickviews), and cinematic travelling plans around the aircraft. FOLLOW for card shortcuts is in Settings › Preferences › Cameras.
 */
export function CameraPage() {
  const control = useControlStyles();
  const styles = useStyles();
  const commands = useFlightDeckCommands();
  const { jump, back } = useCameraJump(commands);
  const camera = useCamera();
  const deckRead = useSystems().data !== undefined;
  // The flight deck is read but the cameras are not: the simulator is in a menu, the world map
  // or the hangar, with no aircraft in the world.
  if (!camera) return <ControlsUnavailable {...(deckRead ? { notice: NO_AIRCRAFT_NOTICE } : {})} />;
  const select = (key: string) => {
    const target = parseTargetKey(key);
    if (target) jump(target);
  };

  return (
    <div className={mergeClasses(control.panels, styles.grid)}>
      <ControlPanel title="CAMERA" id="camera-mode-title" icon="cameraMode" camera={false}>
        <SwitchControl
          label="MODE"
          accessibleLabel="Camera mode"
          options={CAMERA_MODE_OPTIONS}
          value={isSelectableMode(camera.mode) ? camera.mode : null}
          lifecycle={commands.lifecycle(['camera.view'])}
          onSelect={(mode) => {
            jump({ kind: 'mode', mode });
          }}
        />
        <div className={control.row}>
          <CommandStatus lifecycle={commands.lifecycle(['camera.reset'])} control="Camera reset">
            <Button
              icon={<ArrowCounterclockwise20Regular />}
              onClick={() => {
                commands.send({ type: 'camera.reset' });
              }}
            >
              Reset view
            </Button>
          </CommandStatus>
          <Button icon={<ArrowUndo20Regular />} disabled={!back} onClick={back ?? undefined}>
            Return
          </Button>
        </div>
      </ControlPanel>
      {VIEW_PANELS.map(({ type, title, icon }) => (
        <CameraViewsPanel
          key={type}
          type={type}
          title={title}
          icon={icon}
          camera={camera}
          lifecycle={commands.lifecycle(['camera.view'])}
          onSelect={select}
        />
      ))}
      <CameraTravelPanel camera={camera} commands={commands} />
    </div>
  );
}
