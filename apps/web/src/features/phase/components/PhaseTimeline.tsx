import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { TIMELINE, timelineIndex, type OperationalPhase } from '../models/operational-phase';

const useStyles = makeStyles({
  list: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalXS,
    margin: 0,
    padding: 0,
    listStyle: 'none',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.04em',
  },
  step: {
    paddingInline: tokens.spacingHorizontalXS,
    borderRadius: tokens.borderRadiusSmall,
    border: `${tokens.strokeWidthThin} solid transparent`,
    color: tokens.colorNeutralForeground2,
  },
  done: { color: tokens.colorNeutralForeground3 },
  current: {
    color: tokens.colorNeutralForeground1,
    ...shorthands.borderColor(aviationVars.avSelected),
    backgroundColor: tokens.colorNeutralBackground4,
  },
});

/** The eleven steps of the flight, the current one boxed (docs/architecture/17 §8.1.2). */
export function PhaseTimeline({ phase }: { readonly phase: OperationalPhase | null }) {
  const styles = useStyles();
  const current = phase ? timelineIndex(phase) : -1;
  return (
    <ol className={styles.list} aria-label="Flight phases">
      {TIMELINE.map((step, index) => (
        <li
          key={step.label}
          className={mergeClasses(
            styles.step,
            index < current && styles.done,
            index === current && styles.current,
          )}
          aria-current={index === current ? 'step' : undefined}
        >
          {step.label}
        </li>
      ))}
    </ol>
  );
}
