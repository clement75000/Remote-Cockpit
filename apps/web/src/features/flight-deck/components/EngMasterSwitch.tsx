import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { selectorState, type ControlLifecycle } from '../models/command-lifecycle';
import { CommandStatus } from './CommandStatus';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  name: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    color: aviationVars.avPanelLegend,
  },
  /** Bezel and the printed ON / OFF on the panel's outer side. */
  body: {
    position: 'relative',
    display: 'flex',
    alignItems: 'stretch',
    gap: tokens.spacingHorizontalS,
  },
  bodyRight: { flexDirection: 'row-reverse' },
  /** Round bezel; tapping its upper half sets ON, its lower half OFF (each ≥ 44 px). */
  bezel: {
    position: 'relative',
    width: '76px',
    height: `max(76px, calc(${touchTarget.minimum} * 2))`,
  },
  ring: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '72px',
    height: '72px',
    transform: 'translate(-50%, -50%)',
    borderRadius: '50%',
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: `inset 0 2px 6px ${tokens.colorNeutralShadowAmbient}`,
  },
  /** The lever's square black cap printed ENG / n: raised for ON, lowered for OFF. */
  cap: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '50px',
    height: '50px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.borderRadiusMedium,
    // Static tokens: the physical cap stays black with white print in every theme.
    backgroundColor: tokens.colorNeutralBackgroundStatic,
    color: tokens.colorNeutralForegroundStaticInverted,
    fontFamily: tokens.fontFamilyBase,
    fontWeight: tokens.fontWeightBold,
    fontSize: tokens.fontSizeBase400,
    lineHeight: '1.05',
    boxShadow: `0 3px 4px ${tokens.colorNeutralShadowKey}`,
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform',
      transitionDuration: tokens.durationFast,
    },
  },
  capOn: { transform: 'translate(-50%, calc(-50% - 10px))' },
  capOff: { transform: 'translate(-50%, calc(-50% + 10px))' },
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
  },
  upper: { top: 0, height: '50%' },
  lower: { bottom: 0, height: '50%' },
  positions: { display: 'flex', flexDirection: 'column', justifyContent: 'space-between' },
  position: {
    minHeight: '30px',
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    border: 'none',
    background: 'none',
    pointerEvents: 'none',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground3,
    ':focus-visible': { outline: `2px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  current: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightBold },
  pending: { outline: `2px dashed ${aviationVars.avSelected}`, outlineOffset: '2px' },
  failed: { outline: `2px solid ${aviationVars.avCaution}`, outlineOffset: '2px' },
});

export interface EngMasterSwitchProps {
  readonly engine: 1 | 2;
  readonly on: boolean;
  readonly lifecycle: ControlLifecycle;
  /** The guard (lift-to-unlock on the aircraft) is asked by the command layer. */
  readonly onSelect: (on: boolean) => void;
  /** Side the ON / OFF legends are printed on: outward, as on the pedestal. */
  readonly legends: 'left' | 'right';
}

/**
 * A pedestal ENG MASTER lever, drawn as on the A320: a black square cap printed ENG / n in a round
 * bezel, up for ON and down for OFF. The bezel is one touch target split in an ON and an OFF half;
 * the printed ON / OFF are the keyboard and screen-reader controls.
 */
export function EngMasterSwitch({
  engine,
  on,
  lifecycle,
  onSelect,
  legends,
}: EngMasterSwitchProps) {
  const styles = useStyles();
  const state = selectorState(lifecycle);
  const name = `Engine ${String(engine)} master`;
  const set = (next: boolean) => {
    if (next !== on) onSelect(next);
  };
  return (
    <div className={styles.root}>
      <span className={styles.name} aria-hidden="true">
        MASTER {engine}
      </span>
      <CommandStatus lifecycle={lifecycle} control={name}>
        <div
          role="group"
          aria-label={name}
          aria-busy={state === 'pending'}
          className={mergeClasses(
            styles.body,
            legends === 'right' && styles.bodyRight,
            state === 'pending' && styles.pending,
            state === 'failed' && styles.failed,
          )}
        >
          <div className={styles.positions}>
            {(['on', 'off'] as const).map((position) => {
              const current = (position === 'on') === on;
              return (
                <button
                  key={position}
                  type="button"
                  className={mergeClasses(styles.position, current && styles.current)}
                  aria-pressed={current}
                  // Keyboard and screen readers pick a position here; a tap goes to the bezel.
                  onClick={() => {
                    set(position === 'on');
                  }}
                >
                  {position.toUpperCase()}
                </button>
              );
            })}
          </div>
          <span className={styles.bezel}>
            <button
              type="button"
              tabIndex={-1}
              className={mergeClasses(styles.half, styles.upper)}
              aria-label={`${name}: on`}
              onClick={() => {
                set(true);
              }}
            />
            <button
              type="button"
              tabIndex={-1}
              className={mergeClasses(styles.half, styles.lower)}
              aria-label={`${name}: off`}
              onClick={() => {
                set(false);
              }}
            />
            <span aria-hidden="true" className={styles.ring} />
            <span
              aria-hidden="true"
              className={mergeClasses(styles.cap, on ? styles.capOn : styles.capOff)}
            >
              <span>ENG</span>
              <span>{engine}</span>
            </span>
          </span>
        </div>
      </CommandStatus>
    </div>
  );
}
