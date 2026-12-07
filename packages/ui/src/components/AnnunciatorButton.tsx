import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars } from '../theme/themes';
import { touchTarget } from '../theme/sizing';
import { useSettleFlash } from './settle-flash';

/**
 * Lighted pushbutton state, read back from the aircraft (docs/architecture/09-design-system.md §12.4).
 * `pending` = command sent, awaiting read-back; `failed` = no read-back; `fault` = system fault.
 */
export type AnnunciatorState = 'off' | 'on' | 'pending' | 'failed' | 'fault';

/**
 * Colour of a lit legend, as printed on the A320 lens: white (OFF, MAN, X FEED ON), blue (a
 * temporarily selected system: anti-ice ON), green (AVAIL, OPEN), amber (FAULT), red (FIRE).
 */
export type LegendTone = 'white' | 'blue' | 'green' | 'amber' | 'red';

/** One half of the legend window. Unlit legends stay faintly visible, like the real lens. */
export interface LegendLight {
  readonly text: string;
  readonly tone: LegendTone;
  readonly lit: boolean;
}

/** The two-row lens of an overhead pushbutton (upper: FAULT/AVAIL, lower: OFF/ON/MAN). */
export interface PushbuttonLights {
  readonly upper?: LegendLight;
  readonly lower?: LegendLight;
}

export interface AnnunciatorButtonProps {
  /** Panel legend, e.g. "AP1". */
  readonly label: string;
  readonly state: AnnunciatorState;
  readonly onPress: () => void;
  /** Spoken name, e.g. "Autopilot 1". Defaults to the label. */
  readonly accessibleName?: string;
  readonly disabled?: boolean;
  /**
   * Read-back of the system, shown by the light bar whatever the command state, so a pending or
   * failed command never hides the real state. Defaults to `state === 'on'`.
   */
  readonly lit?: boolean;
  /**
   * Armed, not active (e.g. A/THR armed): the bar is a cyan outline instead of a green fill and
   * the button reads "armed", so armed is never mistaken for active (docs/architecture/17 §8.2).
   */
  readonly armed?: boolean;
  /** Second legend line under the label, e.g. "ACTIVE" / "ARMED". */
  readonly legend?: string;
  /**
   * Overhead-style lens instead of the light bar: one button whose legend changes with the state.
   */
  readonly lights?: PushbuttonLights;
  /** Lens buttons only: the panel prints the name above the button, so the lens shows no label. */
  readonly hideLabel?: boolean;
  /**
   * Lens buttons only. `overhead` (default): OFF/ON boxed in the lower row, the dead legend faintly
   * readable. `attention`: a glareshield attention getter (MASTER WARN, MASTER CAUT): a black square
   * lens in its bezel, two unboxed lines that glow when lit and stay dark otherwise.
   */
  readonly lensKind?: 'overhead' | 'attention';
  /** Spoken read-back when lit, e.g. "auto". Defaults to "engaged" (or "armed"). */
  readonly litDescription?: string;
  /**
   * `critical` (72 px) for AP1, AP2, A/THR, LOC, APPR; `control` (64 px) otherwise; `minimum`
   * (44 px) for an app-only option beside a drawing (thrust lever SYNC), not a cockpit key.
   */
  readonly size?: 'control' | 'critical' | 'minimum';
  /**
   * `bar` (default): one status bar under the label. `lines`: three thin lines above the label, lit
   * when the key is on, as on the ECAM control panel and the EFIS ND filter keys. `none`: a key
   * without a light.
   */
  readonly indicator?: 'bar' | 'lines' | 'none';
  /** The lit colour of the `lines`: white (ECAM keys) or green (EFIS ND filters). */
  readonly lineTone?: 'white' | 'green';
  /** `red`: a red key, as EMER CANC on the ECAM control panel. */
  readonly face?: 'red' | undefined;
}

const STATE_DESCRIPTION: Readonly<Record<AnnunciatorState, string>> = {
  off: 'off',
  on: 'engaged',
  pending: 'pending confirmation',
  failed: 'command not confirmed',
  fault: 'fault',
};

const useStyles = makeStyles({
  root: {
    minWidth: touchTarget.flightControl,
    minHeight: touchTarget.flightControl,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingVerticalXS,
    padding: tokens.spacingVerticalS,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    cursor: 'pointer',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    ':disabled': { cursor: 'not-allowed', opacity: 0.5 },
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, box-shadow',
      transitionDuration: tokens.durationUltraFast,
    },
    ':active:not(:disabled)': {
      transform: 'translateY(1px) scale(0.96)',
      boxShadow: tokens.shadow2,
    },
  },
  lensButton: {
    width: touchTarget.flightControl,
    height: touchTarget.flightControl,
    padding: tokens.spacingVerticalXS,
    backgroundColor: tokens.colorNeutralBackground1,
    ...shorthands.borderColor(tokens.colorNeutralStroke2),
    position: 'relative',
    // On a panel material (`--rc-relief`): a reflection across the lens glass, gone once a legend
    // lights so it never dims a FAULT or an ON.
    '::after': {
      content: '""',
      position: 'absolute',
      inset: 0,
      borderRadius: 'inherit',
      backgroundImage: `linear-gradient(135deg, color-mix(in srgb, ${tokens.colorNeutralForeground1} 14%, transparent), transparent 45%)`,
      opacity: 'var(--rc-relief, 0)',
      pointerEvents: 'none',
    },
    ':has([data-lit="true"])::after': { opacity: 0 },
  },
  lens: {
    width: '100%',
    flexGrow: 1,
    display: 'grid',
    gridTemplateRows: '1fr 1fr',
    alignItems: 'center',
    justifyItems: 'center',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    lineHeight: tokens.lineHeightBase200,
  },
  lensRow: { minHeight: '1.25em', opacity: 0.3, color: tokens.colorNeutralForeground3 },
  /** Lower legends (OFF, ON, MAN) sit in an outlined box, like the real lens. */
  lensBox: {
    width: '80%',
    textAlign: 'center',
    border: `${tokens.strokeWidthThick} solid currentColor`,
    borderRadius: '2px',
  },
  /** Glareshield attention getter: black lens in a raised bezel, square corners. */
  attentionButton: {
    backgroundColor: tokens.colorNeutralBackground1,
    ...shorthands.borderColor(tokens.colorNeutralStroke1),
    borderRadius: tokens.borderRadiusSmall,
    boxShadow: `inset 0 0 0 ${tokens.strokeWidthThick} ${tokens.colorNeutralBackground3}, inset 0 2px 8px ${tokens.colorNeutralShadowKeyDarker}`,
  },
  attentionLens: {
    gridTemplateRows: 'auto auto',
    alignContent: 'center',
    rowGap: '2px',
    borderRadius: '2px',
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.02em',
    lineHeight: 1.1,
  },
  /** Lit: the whole lens glows in the legend's colour, as the bulbs behind it light the glass. */
  attentionLensLit: {
    backgroundImage:
      'radial-gradient(closest-side, color-mix(in srgb, currentColor 22%, transparent), transparent)',
  },
  /** A dark attention getter shows no legend: the dead lens is black. */
  attentionRow: { opacity: 0.08, minHeight: 0 },
  lensLit: { opacity: 1, textShadow: '0 0 6px currentColor' },
  lensBoxLit: { boxShadow: '0 0 6px currentColor, inset 0 0 4px currentColor' },
  toneWhite: { color: tokens.colorNeutralForeground1 },
  toneBlue: { color: aviationVars.avSelected },
  toneGreen: { color: aviationVars.avNormal },
  toneAmber: { color: aviationVars.avCaution },
  /** Warning legends (ENG FIRE): red is the warning colour, never decoration. */
  toneRed: { color: aviationVars.avWarning },
  bar: { width: '70%', height: '6px', borderRadius: '2px', backgroundColor: 'transparent' },
  barOn: { backgroundColor: aviationVars.avNormal },
  barArmed: {
    backgroundColor: 'transparent',
    outline: `2px solid ${aviationVars.avSelected}`,
    outlineOffset: '-2px',
  },
  critical: { minWidth: touchTarget.critical, minHeight: touchTarget.critical },
  minimum: {
    minWidth: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    gap: '3px',
    fontSize: tokens.fontSizeBase200,
  },
  barMinimum: { height: '4px' },
  legend: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase100,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
  },
  legendActive: { color: aviationVars.avNormal },
  legendArmed: { color: aviationVars.avSelected },
  barFault: { backgroundColor: aviationVars.avCaution },
  /**
   * A red key face: the warning red deepened with the key's own face, so its light legend keeps
   * text contrast (a bright red would not).
   */
  redFace: {
    backgroundColor: `color-mix(in srgb, ${aviationVars.avWarning} 60%, ${tokens.colorNeutralBackground1})`,
    color: tokens.colorNeutralForeground1,
  },
  /** ECAM and EFIS keys: three thin lines over the legend, dark until the key is lit. */
  ecamLines: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    width: '42%',
  },
  ecamLine: {
    height: '2px',
    borderRadius: '1px',
    backgroundColor: tokens.colorNeutralStroke2,
  },
  ecamLineLit: {
    backgroundColor: tokens.colorNeutralForeground1,
    boxShadow: `0 0 4px ${tokens.colorNeutralForeground1}`,
  },
  ecamLineLitGreen: {
    backgroundColor: aviationVars.avNormal,
    boxShadow: `0 0 4px ${aviationVars.avNormal}`,
  },
  pending: {
    ...shorthands.borderColor(aviationVars.avSelected),
    '@media (prefers-reduced-motion: no-preference)': {
      animationName: { '0%': { opacity: 1 }, '50%': { opacity: 0.55 }, '100%': { opacity: 1 } },
      animationDuration: '900ms',
      animationIterationCount: 'infinite',
    },
  },
  failed: { ...shorthands.borderColor(aviationVars.avCaution), color: aviationVars.avCaution },
});

const TONE_CLASS = {
  white: 'toneWhite',
  blue: 'toneBlue',
  green: 'toneGreen',
  amber: 'toneAmber',
  red: 'toneRed',
} as const satisfies Record<LegendTone, string>;

function Lens({
  lights,
  attention,
}: {
  readonly lights: PushbuttonLights;
  readonly attention: boolean;
}) {
  const styles = useStyles();
  const lit = lights.upper?.lit === true || lights.lower?.lit === true;
  const tone = lights.upper?.tone ?? lights.lower?.tone;
  const row = (light: LegendLight | undefined, boxed: boolean) => (
    <span
      className={mergeClasses(
        styles.lensRow,
        attention && styles.attentionRow,
        light && boxed && styles.lensBox,
        light?.lit && styles[TONE_CLASS[light.tone]],
        light?.lit && styles.lensLit,
        light?.lit && boxed && styles.lensBoxLit,
      )}
      data-lit={light?.lit ?? false}
    >
      {light?.text ?? ''}
    </span>
  );
  return (
    <span
      className={mergeClasses(
        styles.lens,
        attention && styles.attentionLens,
        attention && lit && tone && styles[TONE_CLASS[tone]],
        attention && lit && styles.attentionLensLit,
      )}
      data-testid="annunciator-lens"
      aria-hidden="true"
    >
      {row(lights.upper, false)}
      {row(lights.lower, !attention)}
    </span>
  );
}

export function AnnunciatorButton(props: AnnunciatorButtonProps) {
  const { label, state, onPress, accessibleName = label, disabled = false } = props;
  const armed = props.armed ?? false;
  const lit = props.lit ?? state === 'on';
  const styles = useStyles();
  const flash = useSettleFlash(state === 'pending', state === 'failed');
  const barClass = mergeClasses(
    styles.bar,
    props.size === 'minimum' && styles.barMinimum,
    lit && !armed && state !== 'fault' && styles.barOn,
    lit && armed && state !== 'fault' && styles.barArmed,
    state === 'fault' && styles.barFault,
  );
  // With an explicit read-back, a pending or failed command is announced next to the real state.
  const readBack = lit ? (props.litDescription ?? (armed ? 'armed' : 'engaged')) : 'off';
  const description =
    props.lit === undefined
      ? state === 'on' && armed
        ? 'armed'
        : STATE_DESCRIPTION[state]
      : state === 'on' || state === 'off'
        ? readBack
        : `${readBack}, ${STATE_DESCRIPTION[state]}`;

  return (
    <button
      type="button"
      className={mergeClasses(
        styles.root,
        props.size === 'critical' && styles.critical,
        props.size === 'minimum' && styles.minimum,
        props.face === 'red' && styles.redFace,
        props.lights && styles.lensButton,
        props.lights && props.lensKind === 'attention' && styles.attentionButton,
        state === 'pending' && styles.pending,
        state === 'failed' && styles.failed,
        flash,
      )}
      aria-label={`${accessibleName}, ${description}`}
      aria-pressed={lit}
      aria-busy={state === 'pending'}
      disabled={disabled}
      onClick={onPress}
    >
      {props.indicator === 'lines' ? (
        <span className={styles.ecamLines} data-testid="annunciator-bar" aria-hidden="true">
          {[0, 1, 2].map((line) => (
            <span
              key={line}
              className={mergeClasses(
                styles.ecamLine,
                lit && (props.lineTone === 'green' ? styles.ecamLineLitGreen : styles.ecamLineLit),
              )}
            />
          ))}
        </span>
      ) : null}
      {props.lights && props.hideLabel ? null : <span>{label}</span>}
      {props.legend ? (
        <span
          className={mergeClasses(
            styles.legend,
            lit && (armed ? styles.legendArmed : styles.legendActive),
          )}
          aria-hidden="true"
        >
          {props.legend}
        </span>
      ) : null}
      {props.lights ? (
        <Lens lights={props.lights} attention={props.lensKind === 'attention'} />
      ) : props.indicator === 'lines' || props.indicator === 'none' ? null : (
        <span className={barClass} data-testid="annunciator-bar" aria-hidden="true" />
      )}
    </button>
  );
}
