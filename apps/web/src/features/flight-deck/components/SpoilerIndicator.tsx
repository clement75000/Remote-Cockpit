import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

/** Full spoiler panel deflection drawn at 100 % handle, degrees. */
const FULL_DEG = 50;
/** Spoiler hinge, in drawing units: on the upper skin, ahead of the panel. */
const HINGE = { x: 120, y: 7 };

const useStyles = makeStyles({
  svg: { width: '150px', maxWidth: '100%', height: '40px', flexShrink: 0 },
  wing: { fill: tokens.colorNeutralForeground3 },
  panel: {
    fill: tokens.colorNeutralForeground1,
    transformBox: 'view-box',
    transformOrigin: `${String(HINGE.x)}px ${String(HINGE.y)}px`,
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, fill',
      transitionDuration: '250ms',
      transitionTimingFunction: 'linear',
    },
  },
  armedPanel: { fill: aviationVars.avNormal },
  // Armed: chevrons rise off the panel, one after the other, to say "will deploy on touchdown".
  chevron: {
    fill: 'none',
    stroke: aviationVars.avNormal,
    strokeWidth: 2.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    opacity: 0.9,
    '@media (prefers-reduced-motion: no-preference)': {
      opacity: 0,
      animationName: {
        '0%': { opacity: 0, transform: 'translateY(6px)' },
        '40%': { opacity: 1 },
        '100%': { opacity: 0, transform: 'translateY(-6px)' },
      },
      animationDuration: '1.6s',
      animationIterationCount: 'infinite',
      animationTimingFunction: 'ease-out',
    },
  },
  late: { animationDelay: '0.8s' },
});

/** The spoiler panel at rest, flush with the upper skin aft of the hinge. */
const PANEL_PATH = `M ${String(HINGE.x)} ${String(HINGE.y)} L ${String(HINGE.x + 50)} ${String(HINGE.y + 3)} L ${String(HINGE.x + 50)} ${String(HINGE.y + 6)} L ${String(HINGE.x)} ${String(HINGE.y + 4)} Z`;
const CHEVRON = (y: number) => `M 135 ${String(y + 6)} L 145 ${String(y)} L 155 ${String(y + 6)}`;

export interface SpoilerIndicatorProps {
  /** Speed brake handle, % of full travel. */
  readonly handle: number;
  readonly armed: boolean;
}

/**
 * A wing section with its spoiler panel raised as the handle reports it. Armed ground spoilers
 * light the panel green and send chevrons up off it, the panels' cue that they will deploy.
 */
export function SpoilerIndicator({ handle, armed }: SpoilerIndicatorProps) {
  const styles = useStyles();
  const f = Math.min(100, Math.max(0, handle)) / 100;
  return (
    <svg
      className={styles.svg}
      viewBox="0 0 250 40"
      role="img"
      aria-label={`Spoilers ${String(Math.round(handle))} %${armed ? ', ground spoilers armed' : ''}`}
    >
      <path
        className={styles.wing}
        d="M 4 22 C 4 10, 22 8, 48 9 Q 140 10 240 14 L 240 17 Q 140 30 48 32 C 22 33, 4 32, 4 22 Z"
        transform="translate(0 -2)"
      />
      <path
        className={mergeClasses(styles.panel, armed && styles.armedPanel)}
        d={PANEL_PATH}
        style={{ transform: `rotate(${String(-f * FULL_DEG)}deg)` }}
      />
      {armed ? (
        <g aria-hidden="true">
          <path className={styles.chevron} d={CHEVRON(-2)} />
          <path className={mergeClasses(styles.chevron, styles.late)} d={CHEVRON(-2)} />
        </g>
      ) : null}
    </svg>
  );
}
