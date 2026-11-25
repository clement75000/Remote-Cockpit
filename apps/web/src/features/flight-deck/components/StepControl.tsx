import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  // One line per control: label, step down, read-back, step up. Takes the card's width (capped
  // at its natural 304px) so the keys never spill past the border of a narrow 300px card: the
  // label gives way first, the read-back keeps room for "0.2 DN".
  root: {
    display: 'grid',
    // The label width ignores its content, so stacked rows line their keys up; it shrinks first.
    gridTemplateColumns: 'minmax(0, 80px) auto minmax(64px, 1fr) auto',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    width: '100%',
    maxWidth: '304px',
    minWidth: 0,
  },
  /** Step down, read-back, step up, RESET: the card title names the control. */
  withReset: { gridTemplateColumns: 'auto minmax(64px, 1fr) auto auto' },
  /**
   * Caption on its own line above the keys, as an entry field's label, so the two share a
   * baseline in one row. The read-back has a fixed width: the keys never move with the digits.
   */
  captionAbove: {
    gridTemplateColumns: 'auto 5.5rem auto',
    rowGap: tokens.spacingVerticalXXS,
    width: 'auto',
    '& > :first-child': { gridColumn: '1 / -1', lineHeight: tokens.lineHeightBase300 },
  },
  label: { overflowWrap: 'anywhere' },
  value: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums',
    textAlign: 'center',
    whiteSpace: 'nowrap',
    color: tokens.colorNeutralForeground1,
  },
});

export interface StepControlProps {
  /** Panel legend, e.g. "CAPT PFD". */
  readonly label: string;
  /** Spoken name, e.g. "Captain's PFD brightness". */
  readonly name: string;
  /** The aircraft's read-back as shown, e.g. "75%", "1.2 UP". */
  readonly value: string;
  /** Key legends, e.g. "−" / "+", "L" / "R", "DN" / "UP". */
  readonly decreaseLabel?: string;
  readonly increaseLabel?: string;
  /** `null` = at the end of travel: the key is disabled. */
  readonly onDecrease: (() => void) | null;
  readonly onIncrease: (() => void) | null;
  /** A RESET key at the end of the line (rudder trim); the legend then gives way to it. */
  readonly onReset?: () => void;
  /** The legend as a caption above the keys instead of beside them (not with `onReset`). */
  readonly captionAbove?: boolean;
}

/** A control turned in steps (knob, trim switch), showing the aircraft's read-back between. */
export function StepControl(props: StepControlProps) {
  const { label, name, value, onDecrease, onIncrease, onReset, captionAbove = false } = props;
  const { decreaseLabel = '−', increaseLabel = '+' } = props;
  const styles = useStyles();
  const control = useControlStyles();
  return (
    <div
      role="group"
      aria-label={name}
      className={mergeClasses(
        styles.root,
        onReset && styles.withReset,
        captionAbove && !onReset && styles.captionAbove,
      )}
    >
      {onReset ? null : (
        <span className={mergeClasses(control.caption, styles.label)} aria-hidden="true">
          {label}
        </span>
      )}
      <button
        type="button"
        className={control.button}
        aria-label={`${name}: decrease`}
        disabled={onDecrease === null}
        onClick={onDecrease ?? undefined}
      >
        {decreaseLabel}
      </button>
      <output className={styles.value} aria-label={`${name} ${value}`}>
        {value}
      </output>
      <button
        type="button"
        className={control.button}
        aria-label={`${name}: increase`}
        disabled={onIncrease === null}
        onClick={onIncrease ?? undefined}
      >
        {increaseLabel}
      </button>
      {onReset ? (
        <button
          type="button"
          className={control.button}
          aria-label={`${name}: reset`}
          onClick={onReset}
        >
          RESET
        </button>
      ) : null}
    </div>
  );
}
