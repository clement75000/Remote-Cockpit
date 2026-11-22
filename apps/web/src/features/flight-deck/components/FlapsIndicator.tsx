import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { FLAPS_SURFACE, type FlapsPosition } from '@remote-cockpit/domain';
import { aviationVars } from '@remote-cockpit/ui';

/** Full flap deflection on the A320, degrees. */
const FULL_DEG = 40;
/** Fowler travel at FULL: the flap slides aft as it turns down, in drawing units. */
const FULL_AFT = 16;
/** Flap hinge, in drawing units: the trailing edge of the wing box. */
const HINGE = { x: 150, y: 16 };

const useStyles = makeStyles({
  // Tall enough for the flap at FULL (40°) to stay inside the card.
  svg: { width: '150px', maxWidth: '100%', height: '40px', flexShrink: 0 },
  wing: { fill: tokens.colorNeutralForeground3 },
  flap: {
    fill: tokens.colorNeutralForeground1,
    transformBox: 'view-box',
    transformOrigin: `${String(HINGE.x)}px ${String(HINGE.y)}px`,
    // Follows the live samples (4 Hz): each sample glides into the next.
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, fill',
      transitionDuration: '250ms',
      transitionTimingFunction: 'linear',
    },
  },
  moving: { fill: aviationVars.avCaution },
  target: {
    fill: 'none',
    stroke: tokens.colorNeutralStroke1,
    strokeWidth: 1.5,
    strokeDasharray: '3 3',
    transformBox: 'view-box',
    transformOrigin: `${String(HINGE.x)}px ${String(HINGE.y)}px`,
  },
});

/** The flap shape at rest; turned and slid aft by `pose`. */
const h = (dx: number, dy: number) => `${String(HINGE.x + dx)} ${String(HINGE.y + dy)}`;
/** A Fowler flap: rounded nose tucked in the wing cove, tapering to a sharp trailing edge. */
const FLAP_PATH = `M ${h(-8, -2)} Q ${h(-8, -8)} ${h(6, -7)} Q ${h(40, -4)} ${h(78, 1)} Q ${h(40, 4)} ${h(6, 6)} Q ${h(-8, 6)} ${h(-8, -2)} Z`;

const pose = (surface: number) => {
  const f = Math.min(100, Math.max(0, surface)) / 100;
  return `translateX(${String(f * FULL_AFT)}px) rotate(${String(f * FULL_DEG)}deg)`;
};

/** Where the lever sends the flaps: for CONF 1, the setting nearest the surface (1 or 1+F). */
function leverTarget(flaps: FlapsPosition, surface: number): number {
  const options = FLAPS_SURFACE[flaps];
  return options.reduce((best, at) =>
    Math.abs(at - surface) < Math.abs(best - surface) ? at : best,
  );
}

export interface FlapsIndicatorProps {
  /** Flap surface, % of full travel, as sampled live. */
  readonly surface: number;
  readonly lever: FlapsPosition;
  readonly moving: boolean;
}

/**
 * A wing section, its flap turned and slid aft as the aircraft reports it, live. While the flaps
 * travel the flap is amber and a dashed outline shows where the lever sends it.
 */
export function FlapsIndicator({ surface, lever, moving }: FlapsIndicatorProps) {
  const styles = useStyles();
  const target = leverTarget(lever, surface);
  return (
    <svg
      className={styles.svg}
      viewBox="0 0 250 66"
      role="meter"
      aria-label="Flap surface position"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(surface)}
      aria-valuetext={`${String(Math.round((surface / 100) * FULL_DEG))} degrees`}
    >
      {/* Wing section: rounded leading edge, thinning to the flap hinge. */}
      <path
        className={styles.wing}
        d={`M 4 16 C 4 4, 22 2, 48 3 Q ${String(HINGE.x - 30)} 6 ${String(HINGE.x - 2)} 9 L ${String(HINGE.x - 2)} 23 Q ${String(HINGE.x - 40)} 25 48 26 C 22 27, 4 26, 4 16 Z`}
      />
      {moving ? (
        <path className={styles.target} d={FLAP_PATH} style={{ transform: pose(target) }} />
      ) : null}
      <path
        className={mergeClasses(styles.flap, moving && styles.moving)}
        d={FLAP_PATH}
        style={{ transform: pose(surface) }}
      />
    </svg>
  );
}
