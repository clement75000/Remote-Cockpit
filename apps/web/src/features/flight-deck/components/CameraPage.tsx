import { Button } from '@fluentui/react-components';
import { ArrowCounterclockwise20Regular, ArrowUndo20Regular } from '@fluentui/react-icons';
import type { CameraViewType } from '@remote-cockpit/domain';
import type { IconName } from '../../../shared/icons';
import { useCamera, useCameraJump } from '../hooks/use-camera';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CAMERA_MODE_OPTIONS, isSelectableMode, parseTargetKey } from '../models/camera';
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
  { type: 'instrument', title: 'INSTRUMENTS', icon: 'cameraInstruments' },
  { type: 'quickview', title: 'QUICKVIEWS', icon: 'cameraQuickviews' },
  { type: 'externalQuickview', title: 'EXTERNAL VIEWS', icon: 'cameraExternal' },
];

/**
 * CAM › VIEWS: every simulator camera one touch away (mode, seats, instrument close-ups and
 * quickviews). FOLLOW for card shortcuts is in Settings › Preferences › Cameras.
 */
export function CameraPage() {
  const control = useControlStyles();
  const commands = useFlightDeckCommands();
  const { jump, back } = useCameraJump(commands);
  const camera = useCamera();
  if (!camera) return <ControlsUnavailable />;
  const select = (key: string) => {
    const target = parseTargetKey(key);
    if (target) jump(target);
  };

  return (
    <div className={control.panels}>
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
          <Button
            icon={<ArrowCounterclockwise20Regular />}
            onClick={() => {
              commands.send({ type: 'camera.reset' });
            }}
          >
            Reset view
          </Button>
          <Button icon={<ArrowUndo20Regular />} disabled={!back} onClick={back ?? undefined}>
            Return
          </Button>
          <CommandStatus lifecycle={commands.lifecycle(['camera.reset'])} control="Camera reset" />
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
    </div>
  );
}
