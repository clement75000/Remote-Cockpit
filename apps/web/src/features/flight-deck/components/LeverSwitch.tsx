import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget, type SwitchOption } from '@remote-cockpit/ui';
import { selectorState, type ControlLifecycle } from '../models/command-lifecycle';
import { CommandStatus } from './CommandStatus';
import { useLeverStyles } from './lever-styles';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  title: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    color: aviationVars.avPanelLegend,
  },
  /** Left position · lever · right position on one line; a middle position above or below it. */
  body: {
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: `${touchTarget.minimum} 48px ${touchTarget.minimum}`,
    gridTemplateRows: `auto ${touchTarget.minimum} auto`,
    alignItems: 'center',
    justifyItems: 'center',
  },
  /** Transparent halves over the switch: tap left to move the lever left a step, right to go right. */
  half: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '50%',
    zIndex: 1,
    border: 'none',
    padding: 0,
    background: 'none',
    cursor: 'pointer',
    touchAction: 'manipulation',
  },
  left: { left: 0 },
  right: { right: 0 },
  bezel: { position: 'relative', width: '44px', height: '44px', gridColumn: 2, gridRow: 2 },
  position: {
    minWidth: touchTarget.minimum,
    border: 'none',
    background: 'none',
    padding: 0,
    pointerEvents: 'none',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground3,
    ':focus-visible': { outline: `2px solid ${aviationVars.avSelected}`, outlineOffset: '-2px' },
  },
  first: { gridColumn: 1, gridRow: 2 },
  last: { gridColumn: 3, gridRow: 2 },
  above: { gridColumn: 2, gridRow: 1 },
  below: { gridColumn: 2, gridRow: 3 },
  current: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightBold },
  pending: { outline: `2px dashed ${aviationVars.avSelected}`, outlineOffset: '2px' },
  failed: { outline: `2px solid ${aviationVars.avCaution}`, outlineOffset: '2px' },
});

export interface LeverSwitchProps<V extends string> {
  /** Printed above the switch, e.g. "GCS" or "1". */
  readonly title: string;
  readonly accessibleLabel: string;
  /** Two or three positions, left to right as printed. */
  readonly options: readonly SwitchOption<V>[];
  readonly value: V;
  readonly lifecycle: ControlLifecycle;
  readonly onSelect: (value: V) => void;
  /** Where the middle of three positions is printed: above the lever (SYS) or below it (ADF/VOR). */
  readonly middle?: 'above' | 'below';
}

/**
 * A pedestal toggle switch thrown left or right (WX radar, ADF / VOR): a bat-handle lever in its
 * bezel, seen end-on in the middle of three positions. Tap the left or right half of the switch to
 * move the lever one step that way; keyboard and screen readers pick a printed position instead.
 */
export function LeverSwitch<V extends string>(props: LeverSwitchProps<V>) {
  const { title, accessibleLabel, options, value, lifecycle, onSelect, middle = 'below' } = props;
  const styles = useStyles();
  const lever = useLeverStyles();
  const state = selectorState(lifecycle);
  const index = options.findIndex((option) => option.value === value);
  const last = options.length - 1;
  const tilt = index === 0 ? lever.left : index === last ? lever.right : lever.mid;
  const step = (towards: -1 | 1) => {
    const next = options[index + towards];
    if (next) onSelect(next.value);
  };
  const place = (i: number) => (i === 0 ? styles.first : i === last ? styles.last : styles[middle]);
  return (
    <div className={styles.root}>
      <span className={styles.title} aria-hidden="true">
        {title}
      </span>
      <CommandStatus lifecycle={lifecycle} control={accessibleLabel}>
        <div
          role="group"
          aria-label={accessibleLabel}
          aria-busy={state === 'pending'}
          className={mergeClasses(
            styles.body,
            state === 'pending' && styles.pending,
            state === 'failed' && styles.failed,
          )}
        >
          {[-1, 1].map((towards) => (
            <button
              key={towards}
              type="button"
              tabIndex={-1}
              className={mergeClasses(styles.half, towards < 0 ? styles.left : styles.right)}
              aria-label={`${accessibleLabel}: move ${towards < 0 ? 'left' : 'right'}`}
              onClick={() => {
                step(towards < 0 ? -1 : 1);
              }}
            />
          ))}
          {options.map((option, i) => (
            <button
              key={option.value}
              type="button"
              className={mergeClasses(styles.position, place(i), i === index && styles.current)}
              aria-pressed={i === index}
              // Keyboard and screen readers pick a position here; a tap goes to the switch halves.
              onClick={() => {
                if (option.value !== value) onSelect(option.value);
              }}
            >
              {option.label}
            </button>
          ))}
          <span aria-hidden="true" className={styles.bezel}>
            <span className={lever.ring} />
            <span className={mergeClasses(lever.lever, tilt)} />
          </span>
        </div>
      </CommandStatus>
    </div>
  );
}
