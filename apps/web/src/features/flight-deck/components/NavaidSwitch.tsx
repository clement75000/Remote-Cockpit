import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { NavaidMode } from '@remote-cockpit/domain';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { selectorState, type ControlLifecycle } from '../models/command-lifecycle';
import { NAVAID_POSITIONS } from '../models/efis';
import { CommandStatus } from './CommandStatus';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  /** ADF · lever · VOR on one line, OFF printed under the bezel, as on the EFIS panel. */
  body: {
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: `${touchTarget.minimum} 52px ${touchTarget.minimum}`,
    gridTemplateRows: `${touchTarget.minimum} auto`,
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
  bezel: { position: 'relative', width: '44px', height: '44px', gridColumn: 2, gridRow: 1 },
  ring: {
    position: 'absolute',
    inset: '5px',
    borderRadius: '50%',
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: `inset 0 2px 4px ${tokens.colorNeutralShadowAmbient}`,
  },
  /** The bat-handle lever, seen end-on at OFF and tilted towards ADF or VOR. */
  lever: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '30px',
    height: '12px',
    marginLeft: '-15px',
    marginTop: '-6px',
    borderRadius: '6px',
    backgroundColor: tokens.colorNeutralForeground3,
    boxShadow: `inset 0 -2px 0 ${tokens.colorNeutralStroke1}`,
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform',
      transitionDuration: tokens.durationFast,
    },
  },
  leverAdf: { transform: 'translateX(-12px)' },
  leverOff: { width: '14px', marginLeft: '-7px', height: '14px', marginTop: '-7px' },
  leverVor: { transform: 'translateX(12px)' },
  position: {
    minWidth: touchTarget.minimum,
    border: 'none',
    background: 'none',
    padding: 0,
    pointerEvents: 'none',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground3,
    ':focus-visible': { outline: `2px solid ${aviationVars.avSelected}`, outlineOffset: '-2px' },
  },
  off: { gridColumn: 2, gridRow: 2 },
  current: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightBold },
  number: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    color: tokens.colorNeutralForeground2,
  },
  pending: { outline: `2px dashed ${aviationVars.avSelected}`, outlineOffset: '2px' },
  failed: { outline: `2px solid ${aviationVars.avCaution}`, outlineOffset: '2px' },
});

const LEVER = { adf: 'leverAdf', off: 'leverOff', vor: 'leverVor' } as const;

export interface NavaidSwitchProps {
  /** 1 or 2, printed above the switch. */
  readonly number: 1 | 2;
  readonly accessibleLabel: string;
  readonly value: NavaidMode;
  readonly lifecycle: ControlLifecycle;
  readonly onSelect: (mode: NavaidMode) => void;
}

/**
 * ADF / OFF / VOR toggle under the ND knobs: a bat-handle lever, ADF left, VOR right, OFF in the
 * middle. Tap the left or right half of the switch to move the lever one step that way.
 */
export function NavaidSwitch({
  number,
  accessibleLabel,
  value,
  lifecycle,
  onSelect,
}: NavaidSwitchProps) {
  const styles = useStyles();
  const state = selectorState(lifecycle);
  const index = NAVAID_POSITIONS.findIndex((option) => option.value === value);
  const step = (towards: -1 | 1) => {
    const next = NAVAID_POSITIONS[index + towards];
    if (next) onSelect(next.value);
  };
  const position = (i: number, extra?: string) => {
    const option = NAVAID_POSITIONS[i];
    if (!option) return null;
    return (
      <button
        type="button"
        className={mergeClasses(styles.position, extra, i === index && styles.current)}
        aria-pressed={i === index}
        // Keyboard and screen readers pick a position here; a tap goes to the switch halves.
        onClick={() => {
          if (option.value !== value) onSelect(option.value);
        }}
      >
        {option.label}
      </button>
    );
  };
  return (
    <div className={styles.root}>
      <span className={styles.number} aria-hidden="true">
        {number}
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
          {position(0)}
          <span aria-hidden="true" className={styles.bezel}>
            <span className={styles.ring} />
            <span className={mergeClasses(styles.lever, styles[LEVER[value]])} />
          </span>
          {position(2)}
          {position(1, styles.off)}
        </div>
      </CommandStatus>
    </div>
  );
}
