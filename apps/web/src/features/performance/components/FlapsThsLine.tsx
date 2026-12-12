import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { ReactNode } from 'react';
import type { FlapsThs } from '../models/flaps-ths';
import { usePerformanceStyles } from './styles';

const useStyles = makeStyles({
  line: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: tokens.spacingHorizontalM,
    rowGap: tokens.spacingVerticalXXS,
    margin: 0,
  },
  pair: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalS, margin: 0 },
  note: { margin: 0 },
  term: { fontSize: tokens.fontSizeBase300, letterSpacing: '0.08em' },
  value: {
    margin: 0,
    fontSize: tokens.fontSizeBase600,
    lineHeight: tokens.lineHeightBase600,
    fontWeight: tokens.fontWeightBold,
    color: aviationVars.avSelected,
  },
  compact: { fontSize: tokens.fontSizeBase500, lineHeight: tokens.lineHeightBase500 },
});

export interface FlapsThsLineProps {
  readonly flapsThs: FlapsThs;
  /** The speed strip's size, without the note. */
  readonly compact?: boolean;
  /** Beside the value, e.g. the SET FLAPS/THS button. */
  readonly action?: ReactNode;
}

/** The MCDU PERF TAKE OFF FLAPS/THS entry, e.g. "1/UP0.8", and the CG it was read for. */
export function FlapsThsLine({ flapsThs, compact = false, action }: FlapsThsLineProps) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  return (
    <div className={styles.line}>
      <dl className={styles.pair}>
        <dt className={mergeClasses(styles.term, perf.label)}>FLAPS/THS</dt>
        <dd className={mergeClasses(styles.value, compact && styles.compact, perf.mono)}>
          {flapsThs.value}
        </dd>
      </dl>
      {action}
      {!compact && <p className={mergeClasses(perf.muted, styles.note)}>{flapsThs.note}</p>}
    </div>
  );
}
