import { Button, makeStyles, tokens } from '@fluentui/react-components';
import { Stop20Regular } from '@fluentui/react-icons';
import {
  CAMERA_TRAVEL_PLAN_LIST,
  travelPlanDurationSec,
  travelPlanMismatch,
  travelViewsMissing,
  withHold,
  type CameraTravelPlan,
} from '@remote-cockpit/domain';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useNow } from '../../../shared/hooks/use-now';
import { useCommandLog } from '../hooks/use-cockpit';
import type { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { runningTravel, type CameraDto } from '../models/camera';
import { useCameraTravelStore } from '../state/camera-travel-store';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  // The way to PREFS › Cameras, where the hold time of held shots is set.
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: touchTarget.minimum,
    color: tokens.colorBrandForegroundLink,
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
});

const GROUPS: readonly { readonly group: CameraTravelPlan['group']; readonly title: string }[] = [
  { group: 'ground', title: 'GROUND' },
  { group: 'air', title: 'IN FLIGHT' },
  { group: 'interior', title: 'INTERIOR' },
];

export interface CameraTravelPanelProps {
  readonly camera: CameraDto;
  readonly commands: ReturnType<typeof useFlightDeckCommands>;
}

/**
 * CAM › VIEWS › TRAVELLING (ADR-0024): cinematic camera moves around the aircraft, one touch each.
 * The server flies the camera and gives the view back at the end; STOP gives it back at once,
 * and picking any view takes the camera back too. Plans that do not fit what the aircraft is
 * doing (on the ground, in flight, taxiing) are greyed out with the reason.
 */
export function CameraTravelPanel({ camera, commands }: CameraTravelPanelProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const position = useAircraftState().data?.position;
  const now = useNow(500);
  const running = runningTravel(useCommandLog().data, camera, now);
  const aircraft = position
    ? { onGround: position.onGround, groundSpeed: position.groundSpeed }
    : null;
  const holdSec = useCameraTravelStore((state) => state.holdSec);
  // Plans of held shots go with this device's hold time (PREFS › Cameras).
  const play = (p: CameraTravelPlan) => {
    commands.send(
      p.holds
        ? { type: 'camera.travel', plan: p.id, holdSec }
        : { type: 'camera.travel', plan: p.id },
    );
  };

  return (
    <ControlPanel title="TRAVELLING" id="camera-travel-title" icon="cameraTravel" camera={false}>
      <CommandStatus lifecycle={commands.lifecycle(['camera.travel'])} control="Camera travelling">
        <div className={control.column}>
          {GROUPS.map(({ group, title }) => (
            <div key={group} className={control.column}>
              <span className={control.legend}>{title}</span>
              <div className={control.row}>
                {CAMERA_TRAVEL_PLAN_LIST.filter((p) => p.group === group).map((p) => {
                  const why = aircraft
                    ? (travelPlanMismatch(p, aircraft) ?? travelViewsMissing(p, camera))
                    : 'Aircraft not read yet.';
                  const playing = running?.plan.id === p.id;
                  return (
                    <Button
                      key={p.id}
                      appearance={playing ? 'primary' : 'secondary'}
                      disabled={why !== null}
                      title={why ?? p.description}
                      aria-pressed={playing}
                      onClick={() => {
                        play(p);
                      }}
                    >
                      {`${p.label} · ${String(travelPlanDurationSec(withHold(p, holdSec)))} s`}
                    </Button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className={control.row}>
            <Button
              icon={<Stop20Regular />}
              disabled={!running}
              onClick={() => {
                commands.send({ type: 'camera.stopTravel' });
              }}
            >
              Stop
            </Button>
            <span className={control.legend} aria-live="polite">
              {running ? `PLAYING ${running.plan.label} · ${String(running.remainingSec)} s` : ''}
            </span>
          </div>
          <span className={control.legend}>
            Fixed cuts and Interior hold each shot {String(holdSec)} s ·{' '}
            <Link className={styles.link} to="/settings/preferences#cameras">
              Change in settings
            </Link>
          </span>
          <span className={control.legend}>
            Textures blinking during a move? Set MSFS anti-aliasing to FXAA instead of TAA.
          </span>
        </div>
      </CommandStatus>
    </ControlPanel>
  );
}
