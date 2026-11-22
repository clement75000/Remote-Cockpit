import type { CameraViewType } from '@remote-cockpit/domain';
import type { IconName } from '../../../shared/icons';
import type { ControlLifecycle } from '../models/command-lifecycle';
import { targetKey, viewOptions, type CameraDto } from '../models/camera';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';

export interface CameraViewsPanelProps {
  readonly type: CameraViewType;
  readonly title: string;
  readonly icon: IconName;
  readonly camera: CameraDto;
  readonly lifecycle: ControlLifecycle;
  /** A target key (`instrument:3`). */
  readonly onSelect: (key: string) => void;
}

/** The numbered views of one family (seats, instruments, quickviews); none = no card. */
export function CameraViewsPanel({
  type,
  title,
  icon,
  camera,
  lifecycle,
  onSelect,
}: CameraViewsPanelProps) {
  const options = viewOptions(type, camera);
  if (options.length === 0) return null;
  const view =
    camera.view?.type === type
      ? targetKey({ kind: 'view', view: type, index: camera.view.index })
      : null;
  return (
    <ControlPanel title={title} id={`camera-${type}-title`} icon={icon} camera={false}>
      <SwitchControl
        label={title}
        accessibleLabel={`Camera ${title.toLowerCase()}`}
        hideLabel
        options={options}
        value={view}
        lifecycle={lifecycle}
        onSelect={onSelect}
      />
    </ControlPanel>
  );
}
