import { Body1, Button } from '@fluentui/react-components';
import { Delete20Regular, Record20Regular, RecordStop20Regular } from '@fluentui/react-icons';
import type { RecordingStatusDto } from '@remote-cockpit/shared';
import { useNow } from '../../../shared/hooks/use-now';
import { formatElapsed, formatSize, liveElapsed } from '../models/format';
import { useRecordingActions } from '../hooks/use-recording';
import { NoteForm } from './NoteForm';
import { useReportStyles } from './report-styles';

export interface RecordingControlsProps {
  readonly status: RecordingStatusDto | undefined;
  /** Opens the report form (closing the recording, or as a snapshot without one). */
  readonly onReport: () => void;
}

const STOPPED_BECAUSE = {
  duration: 'it reached its time limit',
  size: 'it reached its size limit',
};

/** Start, mark, stop: the recording's controls, whatever its state. */
export function RecordingControls({ status, onReport }: RecordingControlsProps) {
  const styles = useReportStyles();
  const { start, discard } = useRecordingActions();
  const now = useNow();
  const state = status?.state ?? 'idle';
  const elapsed = status
    ? formatElapsed(
        liveElapsed(status.startedAt, status.elapsedSeconds, state === 'recording', now),
      )
    : '0:00';

  if (state === 'idle') {
    return (
      <>
        <Body1 as="p" className={styles.text}>
          Start recording, then fly until the problem happens. The app records what you tap, what
          the server and the aircraft do, and any error. Then stop and describe what went wrong.
        </Body1>
        <div className={styles.actions}>
          <Button
            appearance="primary"
            className={styles.button}
            icon={<Record20Regular />}
            disabled={start.isPending}
            onClick={() => {
              start.mutate();
            }}
          >
            Start recording
          </Button>
          <Button className={styles.button} onClick={onReport}>
            Report without recording
          </Button>
        </div>
        {start.isError ? <p role="alert">Could not start: {start.error.message}</p> : null}
      </>
    );
  }
  return (
    <>
      <Body1 as="p" className={styles.text} role="status">
        {state === 'recording'
          ? `Recording for ${elapsed}`
          : `Recording stopped after ${elapsed}, because ${STOPPED_BECAUSE[status?.stoppedReason ?? 'duration']}`}
        {status ? ` · ${formatSize(status.sizeBytes)} · started on ${status.startedBy ?? '?'}` : ''}
      </Body1>
      {state === 'recording' ? <NoteForm /> : null}
      <div className={styles.actions}>
        <Button
          appearance="primary"
          className={styles.button}
          icon={<RecordStop20Regular />}
          onClick={onReport}
        >
          {state === 'recording' ? 'Stop and report' : 'Report'}
        </Button>
        <Button
          appearance="subtle"
          className={styles.button}
          icon={<Delete20Regular />}
          disabled={discard.isPending}
          onClick={() => {
            discard.mutate();
          }}
        >
          Discard the recording
        </Button>
      </div>
    </>
  );
}
