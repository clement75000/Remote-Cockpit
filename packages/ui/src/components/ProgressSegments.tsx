import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars } from '../theme/themes';

export type SegmentState = 'done' | 'pending' | 'skipped' | 'current';

export interface ProgressSegmentsProps {
  /** One per item (checklist line, route leg). */
  readonly segments: readonly SegmentState[];
  /** Spoken name, e.g. "After takeoff progress". */
  readonly label: string;
}

const useStyles = makeStyles({
  root: { display: 'flex', gap: '3px', width: '100%', minHeight: '10px' },
  segment: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: '4px',
    height: '10px',
    borderRadius: '2px',
    backgroundColor: tokens.colorNeutralBackground4,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
  },
  done: {
    backgroundColor: aviationVars.avNormal,
    ...shorthands.borderColor(aviationVars.avNormal),
  },
  // Skipped: hatched, so it differs from done by pattern and not only by colour.
  skipped: {
    backgroundImage: `repeating-linear-gradient(135deg, ${aviationVars.avNeutral} 0 2px, transparent 2px 5px)`,
  },
  current: {
    ...shorthands.borderColor(aviationVars.avSelected),
    ...shorthands.borderWidth(tokens.strokeWidthThick),
  },
});

/**
 * One segment per item (docs/architecture/17 §9): green done, grey pending, hatched skipped,
 * cyan-outlined current. Exposed as a progressbar with the count.
 */
export function ProgressSegments({ segments, label }: ProgressSegmentsProps) {
  const styles = useStyles();
  const done = segments.filter((s) => s === 'done' || s === 'skipped').length;
  return (
    <div
      className={styles.root}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={segments.length}
      aria-valuenow={done}
      aria-valuetext={`${String(done)} of ${String(segments.length)}`}
    >
      {segments.map((state, index) => (
        <span
          // Segments are positional: the index is their identity.
          key={index}
          className={mergeClasses(
            styles.segment,
            state === 'done' && styles.done,
            state === 'skipped' && styles.skipped,
            state === 'current' && styles.current,
          )}
        />
      ))}
    </div>
  );
}
