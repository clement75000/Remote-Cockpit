import { makeStyles, tokens } from '@fluentui/react-components';
import { useId } from 'react';

const useStyles = makeStyles({
  group: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, minWidth: 0 },
  /** A group's caption: small capitals, quieter than the values it introduces. */
  title: {
    margin: 0,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: tokens.colorNeutralForeground3,
  },
  grid: {
    display: 'grid',
    // One label width for every group, so the values of all groups start on one edge.
    gridTemplateColumns: 'minmax(7.5rem, max-content) minmax(0, 1fr)',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalXS,
    alignItems: 'baseline',
    margin: 0,
    // Narrow cards (phone, two cards on a tablet): the label above its value, so the value keeps
    // the full width instead of breaking over three lines beside a label column.
    '@container (max-width: 419px)': { gridTemplateColumns: 'minmax(0, 1fr)', rowGap: 0 },
  },
  row: { display: 'contents' },
  // Labels readable in their own right (not the faintest grey), values at in-flight size.
  term: {
    color: tokens.colorNeutralForeground2,
    '@container (max-width: 419px)': { marginTop: tokens.spacingVerticalXS },
  },
  value: {
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    overflowWrap: 'anywhere',
  },
});

/**
 * Label / value pairs as a description list, optionally under a caption; rows without a value
 * are left out, and a group with none renders nothing.
 */
export function FigureList({
  rows,
  title,
}: {
  readonly rows: readonly (readonly [string, string | null])[];
  readonly title?: string;
}) {
  const styles = useStyles();
  const id = useId();
  const shown = rows.filter((row): row is readonly [string, string] => row[1] !== null);
  if (shown.length === 0) return null;
  const list = (
    <dl className={styles.grid} aria-labelledby={title ? id : undefined}>
      {shown.map(([term, value]) => (
        <div key={term} className={styles.row}>
          <dt className={styles.term}>{term}</dt>
          <dd className={styles.value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
  if (!title) return list;
  return (
    <div className={styles.group}>
      <h3 id={id} className={styles.title}>
        {title}
      </h3>
      {list}
    </div>
  );
}
