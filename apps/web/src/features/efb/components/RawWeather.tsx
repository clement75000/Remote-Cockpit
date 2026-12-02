import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useId } from 'react';
import { weatherLines } from '../models/briefing-view';

const useStyles = makeStyles({
  /** Raw weather on its own surface step, set apart from the decoded figures. */
  block: {
    margin: 0,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXXS,
  },
  label: {
    margin: 0,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground3,
  },
  line: {
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase400,
    color: tokens.colorNeutralForeground1,
    overflowWrap: 'anywhere',
  },
  /** TEMPO, BECMG, PROB, FM: indented under the base forecast, so each change reads as one. */
  change: { paddingInlineStart: tokens.spacingHorizontalXL },
});

/** A METAR or TAF, labelled, one line per forecast group. Presentational. */
export function RawWeather({ label, text }: { readonly label: string; readonly text: string }) {
  const styles = useStyles();
  const id = useId();
  return (
    <section className={styles.block} aria-labelledby={id}>
      <h3 id={id} className={styles.label}>
        {label}
      </h3>
      {weatherLines(text).map((line, index) => (
        <p key={index} className={mergeClasses(styles.line, index > 0 && styles.change)}>
          {line}
        </p>
      ))}
    </section>
  );
}
