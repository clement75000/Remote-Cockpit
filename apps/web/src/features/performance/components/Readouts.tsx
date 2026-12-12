import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { ReactNode } from 'react';
import { ONE_COLUMN, usePerformanceStyles } from './styles';

const useStyles = makeStyles({
  /**
   * The readouts follow the result panel's width: all in one row, else two by two. In one column
   * the speed strip above the entries shows them instead (SpeedStrip).
   */
  frame: {
    containerType: 'inline-size',
    minWidth: 0,
    [ONE_COLUMN]: { display: 'none' },
  },
  readouts: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(68px, 1fr))',
    gap: tokens.spacingHorizontalS,
    margin: 0,
    // Never three and one: below four abreast (three digits at 32 px fit a 68 px cell), two by two.
    '@container (max-width: 299.98px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
  },
  readout: {
    display: 'flex',
    flexDirection: 'column-reverse',
    alignItems: 'center',
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXS}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
  },
  value: {
    margin: 0,
    fontSize: tokens.fontSizeHero800,
    lineHeight: tokens.lineHeightHero800,
    fontWeight: tokens.fontWeightBold,
    color: aviationVars.avSelected,
  },
  term: { fontSize: tokens.fontSizeBase300, letterSpacing: '0.08em' },
  facts: {
    display: 'grid',
    gridTemplateColumns: 'max-content 1fr',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalXS,
    margin: 0,
  },
  pair: { display: 'contents' },
  fact: { margin: 0 },
  warnings: { margin: 0, paddingInlineStart: tokens.spacingHorizontalL },
});

export type { SummaryReadout as ReadoutItem } from '../models/result-summary';

/** The numbers the pilot enters in the MCDU, large (FLEX, V1, VR, V2 / VLS, VAPP). */
import type { SummaryReadout as ReadoutItem } from '../models/result-summary';

export function PrimaryReadouts({ items }: { readonly items: readonly ReadoutItem[] }) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  return (
    <div className={styles.frame}>
      <dl className={styles.readouts}>
        {items.map((item) => (
          <div key={item.label} className={styles.readout}>
            <dt className={mergeClasses(styles.term, perf.label)}>{item.label}</dt>
            <dd className={mergeClasses(styles.value, perf.mono)}>{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Secondary results as term/value pairs. */
export function Facts({ items }: { readonly items: readonly ReadoutItem[] }) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  return (
    <dl className={styles.facts}>
      {items.map((item) => (
        <div key={item.label} className={styles.pair}>
          <dt className={perf.label}>{item.label}</dt>
          <dd className={mergeClasses(styles.fact, perf.mono)}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The warnings of a result, in the caution colour and in words. */
export function Warnings({ messages }: { readonly messages: readonly string[] }) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  if (messages.length === 0) return null;
  return (
    <ul className={mergeClasses(styles.warnings, perf.caution)} aria-label="Warnings">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}

/** The verdict, or why there is none, beside the FR-OPS-06 advisory tag: one line. */
export function StatusLine({ children }: { readonly children: ReactNode }) {
  const perf = usePerformanceStyles();
  return (
    <div className={perf.statusLine}>
      {children}
      <p className={perf.simOnly} role="note">
        SIMULATION USE ONLY · ADVISORY
      </p>
    </div>
  );
}
