import { Button, makeStyles, tokens } from '@fluentui/react-components';
import {
  CAMERA_TRAVEL_PLAN_LIST,
  travelPlanDurationSec,
  travelPlanMismatch,
  travelViewsMissing,
  withHold,
  type CameraTravelPlan,
} from '@remote-cockpit/domain';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { Link } from 'react-router';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import type { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { sharedReason, type CameraDto, type RunningTravel } from '../models/camera';
import { useCameraTravelStore } from '../state/camera-travel-store';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { useControlStyles } from './control-styles';

const GROUPS: readonly { readonly group: CameraTravelPlan['group']; readonly title: string }[] = [
  { group: 'ground', title: 'GROUND' },
  { group: 'air', title: 'IN FLIGHT' },
  { group: 'interior', title: 'INTERIOR' },
];

const useStyles = makeStyles({
  // The way to PREFS › Cameras, where the hold time of held shots is set.
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: touchTarget.minimum,
    color: tokens.colorBrandForegroundLink,
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  body: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, width: '100%' },
  group: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  legend: { display: 'flex', flexWrap: 'wrap', columnGap: tokens.spacingHorizontalM },
  reason: { fontSize: tokens.fontSizeBase200, color: tokens.colorNeutralForeground3 },
  tiles: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 12rem), 1fr))',
    gap: touchTarget.gap,
  },
  tile: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: 0 },
  key: {
    minHeight: touchTarget.flightControl,
    justifyContent: 'flex-start',
    textAlign: 'start',
    fontWeight: tokens.fontWeightSemibold,
  },
  note: {
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground3,
  },
});

export interface CameraTravelPanelProps {
  readonly camera: CameraDto;
  readonly commands: ReturnType<typeof useFlightDeckCommands>;
  readonly running: RunningTravel | null;
}

/**
 * CAM › VIEWS › TRAVELLING (ADR-0024): cinematic camera moves around the aircraft, one touch each.
 * The server flies the camera and gives the view back at the end; STOP (NOW SHOWING) gives it back
 * at once, and picking any view takes the camera back too. Each tile says what the move does, or
 * why it cannot play now (on the ground, in flight, taxiing); a reason every plan of a group shares
 * is said once beside the group's legend.
 */
export function CameraTravelPanel({ camera, commands, running }: CameraTravelPanelProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const position = useAircraftState().data?.position;
  const aircraft = position
    ? { onGround: position.onGround, groundSpeed: position.groundSpeed }
    : null;
  const reasonOf = (plan: CameraTravelPlan) =>
    aircraft
      ? (travelPlanMismatch(plan, aircraft) ?? travelViewsMissing(plan, camera))
      : 'Aircraft not read yet.';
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
      <CommandStatus
        className={styles.body}
        lifecycle={commands.lifecycle(['camera.travel'])}
        control="Camera travelling"
      >
        {GROUPS.map(({ group, title }) => {
          const plans = CAMERA_TRAVEL_PLAN_LIST.filter((p) => p.group === group);
          const shared = sharedReason(plans.map(reasonOf));
          return (
            <div key={group} className={styles.group}>
              <span className={styles.legend}>
                <span className={control.legend}>{title}</span>
                {shared ? <span className={styles.reason}>{shared}</span> : null}
              </span>
              <div className={styles.tiles}>
                {plans.map((p) => {
                  const why = reasonOf(p);
                  const playing = running?.plan.id === p.id;
                  const noteId = `camera-travel-${p.id}-note`;
                  return (
                    <div key={p.id} className={styles.tile}>
                      <Button
                        className={styles.key}
                        appearance={playing ? 'primary' : 'secondary'}
                        disabled={why !== null}
                        title={why ?? p.description}
                        aria-pressed={playing}
                        aria-describedby={noteId}
                        onClick={() => {
                          play(p);
                        }}
                      >
                        {`${p.label} · ${String(travelPlanDurationSec(withHold(p, holdSec)))} s`}
                      </Button>
                      <span id={noteId} className={styles.note}>
                        {why === null || why === shared ? p.description : why}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        <span className={styles.reason}>
          Fixed cuts and Interior hold each shot {String(holdSec)} s ·{' '}
          <Link className={styles.link} to="/settings/preferences#cameras">
            Change in settings
          </Link>
        </span>
        <span className={styles.reason}>
          Textures blinking during a move? Set MSFS anti-aliasing to FXAA instead of TAA.
        </span>
      </CommandStatus>
    </ControlPanel>
  );
}
