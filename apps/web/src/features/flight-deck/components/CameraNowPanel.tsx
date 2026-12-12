import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import {
  ArrowCounterclockwise20Regular,
  ArrowUndo20Regular,
  Stop20Regular,
} from '@fluentui/react-icons';
import { touchTarget } from '@remote-cockpit/ui';
import type { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  showingLabel,
  targetLabel,
  type CameraDto,
  type CameraTarget,
  type RunningTravel,
} from '../models/camera';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { panelLegend } from './control-styles';

const useStyles = makeStyles({
  body: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: tokens.spacingHorizontalXXL,
    rowGap: tokens.spacingVerticalM,
    width: '100%',
  },
  now: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: 0 },
  showing: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase600,
    lineHeight: tokens.lineHeightBase600,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.04em',
    color: tokens.colorNeutralForeground1,
  },
  playing: panelLegend(tokens.fontSizeBase300, '0.06em'),
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: touchTarget.gap,
    // Under the readout on a phone (the page grid is the container): the keys share the width.
    '@container (max-width: 34rem)': { width: '100%' },
    // RESET VIEW's command status wrapper grows like the other keys.
    '& > *': { flexGrow: 1 },
  },
  action: { minHeight: touchTarget.standard, flexGrow: 1, userSelect: 'none' },
  /** RESET VIEW fills its command status wrapper (which grows in `actions`). */
  fill: { width: '100%' },
});

export interface CameraNowPanelProps {
  readonly camera: CameraDto;
  readonly commands: ReturnType<typeof useFlightDeckCommands>;
  /** Where RETURN goes, and the jump back there; `null` when there is nowhere to return to. */
  readonly back: { readonly target: CameraTarget; readonly go: () => void } | null;
  readonly running: RunningTravel | null;
}

/**
 * CAM › VIEWS, first row: what the simulator shows now, and the page's three verbs: RESET VIEW,
 * RETURN to the view before the last jump, and STOP the travelling plan that is playing.
 */
export function CameraNowPanel({ camera, commands, back, running }: CameraNowPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="NOW SHOWING" id="camera-now-title" icon="camera" camera={false}>
      <div className={styles.body}>
        <div className={styles.now} aria-live="polite">
          <span className={styles.showing}>{showingLabel(camera)}</span>
          {running ? (
            <span className={styles.playing}>
              {`PLAYING ${running.plan.label} · ${String(running.remainingSec)} s`}
            </span>
          ) : null}
        </div>
        <div className={styles.actions}>
          <Button
            className={styles.action}
            appearance={running ? 'primary' : 'secondary'}
            icon={<Stop20Regular />}
            disabled={!running}
            onClick={() => {
              commands.send({ type: 'camera.stopTravel' });
            }}
          >
            Stop
          </Button>
          <Button
            className={styles.action}
            icon={<ArrowUndo20Regular />}
            disabled={!back}
            onClick={back?.go}
          >
            {back ? `Return to ${targetLabel(back.target)}` : 'Return'}
          </Button>
          <CommandStatus lifecycle={commands.lifecycle(['camera.reset'])} control="Camera reset">
            <Button
              className={mergeClasses(styles.action, styles.fill)}
              icon={<ArrowCounterclockwise20Regular />}
              onClick={() => {
                commands.send({ type: 'camera.reset' });
              }}
            >
              Reset view
            </Button>
          </CommandStatus>
        </div>
      </div>
    </ControlPanel>
  );
}
