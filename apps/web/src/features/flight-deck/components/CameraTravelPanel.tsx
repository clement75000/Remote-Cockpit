import { ToggleButton } from '@fluentui/react-components';
import { Info20Regular, Settings20Regular } from '@fluentui/react-icons';
import {
  CAMERA_TRAVEL_PLAN_LIST,
  travelPlanMismatch,
  travelViewsMissing,
  type CameraTravelPlan,
} from '@remote-cockpit/domain';
import { Link } from 'react-router';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import type { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import type { CameraDto, RunningTravel } from '../models/camera';
import { useCameraTravelStore } from '../state/camera-travel-store';
import { CameraTravelGroup } from './CameraTravelGroup';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { useTravelStyles } from './camera-travel-styles';

/**
 * GROUND first (eight plans, most of them greyed at any one time), then ANY TIME, then IN
 * FLIGHT's nine plans.
 */
const GROUPS: readonly { readonly group: CameraTravelPlan['group']; readonly title: string }[] = [
  { group: 'ground', title: 'GROUND' },
  { group: 'interior', title: 'ANY TIME' },
  { group: 'air', title: 'IN FLIGHT' },
];

export interface CameraTravelPanelProps {
  readonly camera: CameraDto;
  readonly commands: ReturnType<typeof useFlightDeckCommands>;
  readonly running: RunningTravel | null;
}

/**
 * CAM › VIEWS › TRAVELLING (ADR-0024): cinematic camera moves around the aircraft, one touch each.
 * The server flies the camera and gives the view back at the end; STOP (NOW SHOWING) gives it back
 * at once, and picking any view takes the camera back too. A key says why it cannot play now (on
 * the ground, in flight, taxiing); ABOUT writes what each move does under its key.
 */
export function CameraTravelPanel({ camera, commands, running }: CameraTravelPanelProps) {
  const styles = useTravelStyles();
  const position = useAircraftState().data?.position;
  const aircraft = position
    ? { onGround: position.onGround, groundSpeed: position.groundSpeed }
    : null;
  const reasonOf = (plan: CameraTravelPlan) =>
    aircraft
      ? (travelPlanMismatch(plan, aircraft) ?? travelViewsMissing(plan, camera))
      : 'Aircraft not read yet.';
  const holdSec = useCameraTravelStore((state) => state.holdSec);
  const showAbout = useCameraTravelStore((state) => state.showAbout);
  const setShowAbout = useCameraTravelStore((state) => state.setShowAbout);
  // Plans of held shots go with this device's hold time (PREFS › Cameras).
  const play = (p: CameraTravelPlan) => {
    commands.send(
      p.holds
        ? { type: 'camera.travel', plan: p.id, holdSec }
        : { type: 'camera.travel', plan: p.id },
    );
  };

  const actions = (
    <div className={styles.actions}>
      {/* The way to PREFS › Cameras, where the hold time of held shots is set. */}
      <Link
        className={styles.linkKey}
        to="/settings/preferences#cameras"
        aria-label={`Fixed cuts, Seats & windows and Exterior cams hold each shot ${String(holdSec)} s: change in settings`}
      >
        <Settings20Regular aria-hidden />
        {`Hold ${String(holdSec)} s`}
      </Link>
      <ToggleButton
        className={styles.headerKey}
        icon={<Info20Regular />}
        checked={showAbout}
        onClick={() => {
          setShowAbout(!showAbout);
        }}
      >
        About moves
      </ToggleButton>
    </div>
  );

  return (
    <ControlPanel
      title="TRAVELLING"
      id="camera-travel-title"
      icon="cameraTravel"
      camera={false}
      actions={actions}
    >
      <CommandStatus
        className={styles.body}
        lifecycle={commands.lifecycle(['camera.travel'])}
        control="Camera travelling"
      >
        <div className={styles.groups}>
          {GROUPS.map(({ group, title }) => (
            <CameraTravelGroup
              key={group}
              title={title}
              plans={CAMERA_TRAVEL_PLAN_LIST.filter((p) => p.group === group)}
              reasonOf={reasonOf}
              holdSec={holdSec}
              running={running}
              showAbout={showAbout}
              onPlay={play}
            />
          ))}
        </div>
        {showAbout ? (
          <p className={styles.note}>
            Fixed cuts, Seats & windows and Exterior cams hold each shot {String(holdSec)} s.
            Textures blinking during a move? Set MSFS anti-aliasing to FXAA instead of TAA.
          </p>
        ) : null}
      </CommandStatus>
    </ControlPanel>
  );
}
