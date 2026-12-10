import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { FlapsThs } from '../models/flaps-ths';
import { FlapsThsLine } from './FlapsThsLine';
import type { ReadoutItem } from './Readouts';
import { usePerformanceStyles } from './styles';

const useStyles = makeStyles({
  /**
   * One column only (phones, narrow windows): pinned to the top of the page's scroll region, so the
   * speeds follow every entry. Beside the entries the result card shows them instead.
   */
  strip: {
    position: 'sticky',
    top: 0,
    zIndex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusLarge,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: tokens.shadow8,
    '@container perf-page (min-width: 660px)': { display: 'none' },
  },
  readouts: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(0, 1fr))',
    gridAutoFlow: 'column',
    gap: tokens.spacingHorizontalS,
    margin: 0,
  },
  readout: {
    display: 'flex',
    flexDirection: 'column-reverse',
    alignItems: 'center',
    minWidth: 0,
  },
  value: {
    margin: 0,
    fontSize: tokens.fontSizeHero700,
    lineHeight: tokens.lineHeightHero700,
    fontWeight: tokens.fontWeightBold,
    color: aviationVars.avSelected,
  },
  status: { margin: 0, fontSize: tokens.fontSizeBase300, letterSpacing: '0.06em' },
});

export interface SpeedStripProps {
  /** `null` while the entries give no result: the message says why. */
  readonly items: readonly ReadoutItem[] | null;
  readonly status: string;
  readonly ok: boolean;
  /** Takeoff only: the MCDU FLAPS/THS entry. */
  readonly flapsThs?: FlapsThs;
}

/**
 * FLEX · V1 · VR · V2 and FLAPS/THS (or VLS · VAPP · LDR) and the verdict, compact, above the
 * entries.
 */
export function SpeedStrip({ items, status, ok, flapsThs }: SpeedStripProps) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  return (
    <section className={styles.strip} aria-label="Result summary">
      <p className={mergeClasses(styles.status, perf.mono, ok ? perf.ok : perf.caution)}>
        {ok ? '✓ ' : '⚠ '}
        {status}
      </p>
      {items && (
        <dl className={styles.readouts}>
          {items.map((item) => (
            <div key={item.label} className={styles.readout}>
              <dt className={perf.label}>{item.label}</dt>
              <dd className={mergeClasses(styles.value, perf.mono)}>{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {flapsThs && <FlapsThsLine flapsThs={flapsThs} compact />}
    </section>
  );
}
