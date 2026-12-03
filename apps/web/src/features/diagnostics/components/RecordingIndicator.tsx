import { makeStyles, tokens } from '@fluentui/react-components';
import { NavLink } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useNow } from '../../../shared/hooks/use-now';
import { useRecordingStatus } from '../hooks/use-recording';
import { formatElapsed, liveElapsed } from '../models/format';

const useStyles = makeStyles({
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    flexShrink: 0,
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontVariantNumeric: 'tabular-nums',
    textDecoration: 'none',
    ':hover': { backgroundColor: tokens.colorNeutralBackground3 },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '-3px' },
  },
  // The recording dot: a camera's REC light, not an aviation status (the text says it too).
  dot: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    backgroundColor: tokens.colorPaletteRedBackground3,
  },
  paused: { backgroundColor: tokens.colorNeutralForeground3 },
});

/**
 * In the status strip while a problem recording runs (on any device): REC and its time. Opens
 * Settings › Report a problem to add a note or stop and report.
 */
export function RecordingIndicator() {
  const styles = useStyles();
  const status = useRecordingStatus().data;
  const now = useNow();
  if (!status || status.state === 'idle') return null;
  const recording = status.state === 'recording';
  const elapsed = formatElapsed(
    liveElapsed(status.startedAt, status.elapsedSeconds, recording, now),
  );
  return (
    <NavLink
      to="/settings/report"
      className={styles.link}
      aria-label={
        recording
          ? `Recording a problem, ${elapsed}. Open to add a note or report.`
          : 'Problem recording stopped. Open to report it.'
      }
    >
      <span className={recording ? styles.dot : `${styles.dot} ${styles.paused}`} aria-hidden />
      <span aria-hidden>{recording ? `REC ${elapsed}` : 'REC STOP'}</span>
    </NavLink>
  );
}
