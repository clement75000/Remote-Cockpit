import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { usePerformanceStyles } from './styles';

const useStyles = makeStyles({
  readouts: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))',
    gap: tokens.spacingHorizontalS,
    margin: 0,
  },
  readout: {
    display: 'flex',
    flexDirection: 'column-reverse',
    alignItems: 'center',
    padding: tokens.spacingVerticalS,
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
  term: { fontSize: tokens.fontSizeBase200, letterSpacing: '0.08em' },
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

export interface ReadoutItem {
  readonly label: string;
  readonly value: string;
}

/** The numbers the pilot enters in the MCDU, large (FLEX, V1, VR, V2 / VLS, VAPP). */
export function PrimaryReadouts({ items }: { readonly items: readonly ReadoutItem[] }) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  return (
    <dl className={styles.readouts}>
      {items.map((item) => (
        <div key={item.label} className={styles.readout}>
          <dt className={mergeClasses(styles.term, perf.label)}>{item.label}</dt>
          <dd className={mergeClasses(styles.value, perf.mono)}>{item.value}</dd>
        </div>
      ))}
    </dl>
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
