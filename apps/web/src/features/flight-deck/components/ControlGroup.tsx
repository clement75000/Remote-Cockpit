import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  root: {
    flexBasis: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    paddingTop: tokens.spacingVerticalS,
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    ':first-child': { borderTop: 'none', paddingTop: 0 },
  },
  /** Sections side by side: a vertical rule between them instead of a horizontal one. */
  inline: {
    flex: '1 1 260px',
    minWidth: 0,
    paddingTop: 0,
    borderTop: 'none',
    paddingLeft: tokens.spacingHorizontalL,
    borderLeft: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    ':first-child': { borderLeft: 'none', paddingLeft: 0 },
  },
  title: {
    margin: 0,
    fontSize: tokens.fontSizeBase100,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.1em',
    color: tokens.colorNeutralForeground3,
  },
});

export interface ControlGroupProps {
  /** Category legend inside the card, e.g. "TRANSPONDER". */
  readonly title: string;
  readonly children: ReactNode;
  /** Laid beside the other sections of a wide card rather than stacked. */
  readonly inline?: boolean;
}

/** A category inside a panel card: a thin rule, a small legend, its controls side by side. */
export function ControlGroup({ title, children, inline = false }: ControlGroupProps) {
  const styles = useStyles();
  const control = useControlStyles();
  return (
    <div
      role="group"
      aria-label={title}
      className={mergeClasses(styles.root, inline && styles.inline)}
    >
      <h3 className={styles.title}>{title}</h3>
      <div className={control.switches}>{children}</div>
    </div>
  );
}
