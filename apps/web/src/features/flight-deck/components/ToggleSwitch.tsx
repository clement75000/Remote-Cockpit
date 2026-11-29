import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget, type SwitchOption } from '@remote-cockpit/ui';
import { selectorState, type ControlLifecycle } from '../models/command-lifecycle';
import type { LeverHandle } from '../models/panels';
import { CommandStatus } from './CommandStatus';
import { HandleSwitch } from './HandleSwitch';

/** Height of one printed position; the lever spans them all. */
/** Height of one printed position: the whole switch is the touch target, split in halves. */
const ROW = '30px';

export const useToggleSwitchStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' },
  name: {
    // Long titles on two lines, as printed (ICE IND & / STBY COMPASS), not over the next switch.
    maxWidth: '9em',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    color: aviationVars.avPanelLegend,
  },
  /** Two printed lines' room, text at the bottom, as a pushbutton title beside it. */
  twoLineName: {
    display: 'flex',
    alignItems: 'flex-end',
    lineHeight: tokens.lineHeightBase200,
    minHeight: `calc(${tokens.lineHeightBase200} * 2)`,
  },
  /** The two lines' room with the text on the first, level with the titles beside it (INT LT). */
  twoLineNameTop: { alignItems: 'flex-start' },
  body: {
    position: 'relative',
    display: 'flex',
    alignItems: 'stretch',
    gap: tokens.spacingHorizontalXS,
    minWidth: touchTarget.minimum,
    // Two touch targets tall, so each half (up, down) is at least 44 px even for ON/OFF.
    minHeight: `calc(${touchTarget.minimum} * 2)`,
  },
  /** The bezel and its lever; tapping its upper or lower half moves the lever one step. */
  bezel: { position: 'relative', width: '44px' },
  /** Transparent halves over the whole switch: each at least 44 px, as a touch target. */
  half: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1,
    border: 'none',
    padding: 0,
    background: 'none',
    cursor: 'pointer',
    touchAction: 'manipulation',
    ':disabled': { cursor: 'not-allowed' },
  },
  upper: { top: 0, height: '50%' },
  lower: { bottom: 0, height: '50%' },
  ring: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '34px',
    height: '34px',
    transform: 'translate(-50%, -50%)',
    borderRadius: '50%',
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: `inset 0 2px 4px ${tokens.colorNeutralShadowAmbient}`,
  },
  /** The bat-handle lever: a shaft from the bezel's centre and a round tip at its end. */
  lever: {
    position: 'absolute',
    left: '50%',
    width: '10px',
    height: '26px',
    marginLeft: '-5px',
    borderRadius: '5px',
    backgroundColor: tokens.colorNeutralForeground3,
    boxShadow: `inset -2px 0 0 ${tokens.colorNeutralStroke1}`,
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'top',
      transitionDuration: tokens.durationFast,
    },
  },
  leverUp: { top: 'calc(50% - 26px)' },
  leverDown: { top: '50%' },
  leverMid: { top: 'calc(50% - 5px)', height: '10px' },
  tip: {
    position: 'absolute',
    left: '50%',
    width: '18px',
    height: '18px',
    marginLeft: '-9px',
    borderRadius: '50%',
    backgroundColor: tokens.colorNeutralForeground2,
    boxShadow: `inset -3px -3px 0 ${tokens.colorNeutralStroke1}, 0 2px 3px ${tokens.colorNeutralShadowAmbient}`,
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'top',
      transitionDuration: tokens.durationFast,
    },
  },
  tipUp: { top: 'calc(50% - 32px)' },
  tipDown: { top: 'calc(50% + 14px)' },
  tipMid: { top: 'calc(50% - 9px)' },
  positions: { display: 'flex', flexDirection: 'column', justifyContent: 'center' },
  position: {
    minHeight: ROW,
    minWidth: '44px',
    padding: `0 ${tokens.spacingHorizontalXS}`,
    display: 'flex',
    alignItems: 'center',
    border: 'none',
    background: 'none',
    pointerEvents: 'none',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground3,
    touchAction: 'manipulation',
    ':focus-visible': { outline: `2px solid ${aviationVars.avSelected}`, outlineOffset: '-2px' },
  },
  current: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightBold },
  disabled: { opacity: 0.5 },
  pending: { outline: `2px dashed ${aviationVars.avSelected}`, outlineOffset: '-2px' },
  failed: { outline: `2px solid ${aviationVars.avCaution}`, outlineOffset: '-2px' },
});

export type LeverWay = 'up' | 'down' | 'mid';

/** Up for the upper positions, down for the lower ones, end-on in the middle of three. */
export function leverWay(index: number, rows: number): LeverWay {
  const middle = (rows - 1) / 2;
  const at = index < 0 ? middle : index;
  return at < middle ? 'up' : at > middle ? 'down' : 'mid';
}

/** One touch target over a switch: its upper half moves the lever up a step, its lower half down. */
export function SwitchHalves({
  accessibleLabel,
  disabled,
  onStep,
}: {
  readonly accessibleLabel: string;
  readonly disabled: boolean | undefined;
  readonly onStep: (towards: -1 | 1) => void;
}) {
  const styles = useToggleSwitchStyles();
  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        className={mergeClasses(styles.half, styles.upper)}
        aria-label={`${accessibleLabel}: move up`}
        disabled={disabled}
        onClick={() => {
          onStep(-1);
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        className={mergeClasses(styles.half, styles.lower)}
        aria-label={`${accessibleLabel}: move down`}
        disabled={disabled}
        onClick={() => {
          onStep(1);
        }}
      />
    </>
  );
}

/** The bezel and its bat-handle lever, pointing the way the switch is set. */
export function SwitchBezel({ way }: { readonly way: LeverWay }) {
  const styles = useToggleSwitchStyles();
  return (
    <span aria-hidden="true" className={styles.bezel}>
      <span className={styles.ring} />
      <span
        className={mergeClasses(
          styles.lever,
          way === 'up' ? styles.leverUp : way === 'down' ? styles.leverDown : styles.leverMid,
        )}
      />
      <span
        className={mergeClasses(
          styles.tip,
          way === 'up' ? styles.tipUp : way === 'down' ? styles.tipDown : styles.tipMid,
        )}
      />
    </span>
  );
}

export interface ToggleSwitchControlProps<V extends string> {
  /** Printed above the switch, e.g. "STROBE". */
  readonly label: string;
  readonly accessibleLabel: string;
  /** Positions from the bottom (OFF) to the top (ON), as `lightOptions` lists them. */
  readonly options: readonly SwitchOption<V>[];
  readonly value: V | null;
  readonly lifecycle: ControlLifecycle;
  readonly onSelect: (value: V) => void;
  /** Inactive (e.g. MAN V/S CTL while MODE SEL is on AUTO). */
  readonly disabled?: boolean;
  /**
   * Title on two lines' room, so switches side by side start on one line: `true` (or `bottom`)
   * with the text on the lower line, as pushbutton titles beside it; `top` on the upper line.
   */
  readonly twoLineTitle?: boolean | 'top' | 'bottom';
  /** Drawn as the real switch with this handle (EXT LT); default: the plain bat-handle lever. */
  readonly handle?: LeverHandle;
}

/**
 * An overhead toggle switch (EXT LT, SIGNS, INT LT): a bat-handle lever in its bezel, the
 * positions printed beside it, top to bottom. The lever shows the aircraft's read-back. The whole
 * switch is one touch target: tap its upper half to move the lever up a step, its lower half down.
 */
export function ToggleSwitchControl<V extends string>(props: ToggleSwitchControlProps<V>) {
  const { options, value, lifecycle, onSelect } = props;
  const styles = useToggleSwitchStyles();
  // Top to bottom, as printed: the last option (ON) on top.
  const printed = [...options].reverse();
  const index = printed.findIndex((option) => option.value === value);
  const rows = printed.length;
  const state = selectorState(lifecycle);
  const step = (towards: -1 | 1) => {
    const next = printed[Math.min(rows - 1, Math.max(0, (index < 0 ? rows - 1 : index) + towards))];
    if (next && next.value !== value) onSelect(next.value);
  };
  const way = leverWay(index, rows);
  return (
    <div className={styles.root}>
      <span
        className={mergeClasses(
          styles.name,
          props.twoLineTitle && styles.twoLineName,
          props.twoLineTitle === 'top' && styles.twoLineNameTop,
        )}
        aria-hidden="true"
      >
        {props.label}
      </span>
      <CommandStatus lifecycle={lifecycle} control={props.accessibleLabel}>
        <div
          role="group"
          aria-label={props.accessibleLabel}
          aria-busy={state === 'pending'}
          className={mergeClasses(
            styles.body,
            props.disabled && styles.disabled,
            state === 'pending' && styles.pending,
            state === 'failed' && styles.failed,
          )}
        >
          <SwitchHalves
            accessibleLabel={props.accessibleLabel}
            disabled={props.disabled}
            onStep={step}
          />
          {props.handle ? (
            <HandleSwitch way={way} handle={props.handle} />
          ) : (
            <SwitchBezel way={way} />
          )}
          <div className={styles.positions}>
            {printed.map((option, i) => (
              <button
                key={option.value}
                type="button"
                className={mergeClasses(styles.position, i === index && styles.current)}
                aria-pressed={i === index}
                aria-label={option.label === '' ? option.value : undefined}
                disabled={props.disabled}
                // Keyboard and screen readers pick a position here; a tap goes to the switch.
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
