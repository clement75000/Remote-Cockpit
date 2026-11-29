import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget, type SwitchOption } from '@remote-cockpit/ui';
import { selectorState, type ControlLifecycle } from '../models/command-lifecycle';
import { CommandStatus } from './CommandStatus';
import { HandleSwitch } from './HandleSwitch';
import { SwitchHalves, leverWay, useToggleSwitchStyles } from './ToggleSwitch';

/** The switch bezel's width (ToggleSwitch): its centre is where the bracket's ends come down. */
const BEZEL_HALF = '22px';
const LINE = tokens.strokeWidthThick;
/** The column gap of the panel grid the pair spans two columns of (EXT LT). */
const GAP = tokens.spacingHorizontalM;

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    // Room under the bracket's ends for L and R, clear of both the bracket and the switches.
    gap: tokens.spacingVerticalXXL,
  },
  /**
   * ┌── LAND ──┐: the printed bracket from the L switch's centre to the R switch's, its ends
   * turning down to L and R.
   */
  title: {
    display: 'flex',
    alignItems: 'stretch',
    gap: tokens.spacingHorizontalXS,
    marginLeft: `calc(${BEZEL_HALF} - ${LINE} / 2)`,
    marginRight: `calc(50% - ${GAP} / 2 - ${BEZEL_HALF} - ${LINE} / 2)`,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    color: aviationVars.avPanelLegend,
    '::before': {
      content: '""',
      flexGrow: 1,
      marginTop: '0.6em',
      borderTop: `${LINE} solid currentColor`,
      borderLeft: `${LINE} solid currentColor`,
    },
    '::after': {
      content: '""',
      flexGrow: 1,
      marginTop: '0.6em',
      borderTop: `${LINE} solid currentColor`,
      borderRight: `${LINE} solid currentColor`,
    },
  },
  /**
   * The panel grid's two columns, gap included: L at the start of the first (under BEACON), R at
   * the start of the second (under WING), the positions printed halfway between them.
   */
  row: {
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    columnGap: GAP,
  },
  /** The positions, centred between the two switches' centres. */
  positions: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: `calc(25% + ${GAP} / 4 + ${BEZEL_HALF})`,
    transform: 'translateX(-50%)',
    // One width for every legend, each centred in it: ON, OFF and RETRACT on one axis.
    alignItems: 'stretch',
  },
  position: { justifyContent: 'center', textAlign: 'center' },
  /** At the start of its column, so R's switch sits right under the switch above it (WING). */
  side: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  /** L and R under the bracket's ends, above their switches (not pushing them down). */
  sideName: {
    position: 'absolute',
    bottom: `calc(100% + ${tokens.spacingVerticalXXS})`,
    left: 0,
    width: '44px',
    textAlign: 'center',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase100,
    fontWeight: tokens.fontWeightBold,
    color: aviationVars.avPanelLegend,
  },
  switch: { position: 'relative', display: 'flex', minHeight: `calc(${touchTarget.minimum} * 2)` },
});

export interface DualToggleSwitchProps<V extends string> {
  /** Printed in the bracket over both switches, e.g. "LAND". */
  readonly label: string;
  readonly accessibleLabel: string;
  /** Positions from the bottom to the top, as `lightOptions` lists them. */
  readonly options: readonly SwitchOption<V>[];
  readonly value: V | null;
  readonly lifecycle: ControlLifecycle;
  readonly onSelect: (value: V) => void;
}

/**
 * A pair of overhead switches under one bracket (LAND: L and R), spanning two columns of the
 * panel grid: L with its positions printed beside it, R under the next column's switch. Each is
 * drawn as the real LAND switch, its flat paddle thrown up (ON), down (RETRACT) or end-on (OFF).
 * Both work the same lights here: the aircraft profile sets left and right together, so
 * either switch moves both, and both show the one read-back.
 */
export function DualToggleSwitch<V extends string>(props: DualToggleSwitchProps<V>) {
  const { options, value, lifecycle, onSelect, accessibleLabel } = props;
  const styles = useStyles();
  const toggle = useToggleSwitchStyles();
  const printed = [...options].reverse();
  const index = printed.findIndex((option) => option.value === value);
  const rows = printed.length;
  const state = selectorState(lifecycle);
  const step = (towards: -1 | 1) => {
    const next = printed[Math.min(rows - 1, Math.max(0, (index < 0 ? rows - 1 : index) + towards))];
    if (next && next.value !== value) onSelect(next.value);
  };
  const way = leverWay(index, rows);
  const side = (name: 'L' | 'R') => (
    <div className={styles.side}>
      <span aria-hidden="true" className={styles.sideName}>
        {name}
      </span>
      <span className={styles.switch}>
        <SwitchHalves
          accessibleLabel={`${accessibleLabel} ${name}`}
          disabled={false}
          onStep={step}
        />
        <HandleSwitch way={way} handle="land" />
      </span>
    </div>
  );
  return (
    <div className={styles.root}>
      <span aria-hidden="true" className={styles.title}>
        {props.label}
      </span>
      <CommandStatus lifecycle={lifecycle} control={accessibleLabel}>
        <div
          role="group"
          aria-label={accessibleLabel}
          aria-busy={state === 'pending'}
          className={mergeClasses(
            styles.row,
            state === 'pending' && toggle.pending,
            state === 'failed' && toggle.failed,
          )}
        >
          {side('L')}
          {side('R')}
          <div className={mergeClasses(toggle.positions, styles.positions)}>
            {printed.map((option, i) => (
              <button
                key={option.value}
                type="button"
                className={mergeClasses(
                  toggle.position,
                  styles.position,
                  i === index && toggle.current,
                )}
                aria-pressed={i === index}
                aria-label={option.label === '' ? option.value : undefined}
                // Keyboard and screen readers pick a position here; a tap goes to a switch.
                onClick={() => {
                  if (option.value !== value) onSelect(option.value);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </CommandStatus>
    </div>
  );
}
